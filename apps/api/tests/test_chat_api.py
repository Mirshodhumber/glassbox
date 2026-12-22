import asyncio
import json
from datetime import date

import httpx
import pytest
from assistant.fakes import ScriptedLLM, text_reply, tool_reply
from fastapi import FastAPI

from glassbox_api.assistant.pricing import Usage
from glassbox_api.assistant.usage import today
from glassbox_api.config import Settings
from glassbox_api.routes import chat as chat_routes
from glassbox_api.tracing.models import Status

QUESTION = {"question": "Why does income matter so much?"}


def parse_sse(body: str) -> list[dict[str, object]]:
    events = []
    for block in body.split("\n\n"):
        data = [line[6:] for line in block.splitlines() if line.startswith("data: ")]
        if data:
            events.append(json.loads("".join(data)))
    return events


@pytest.fixture
def settings() -> Settings:
    # assistant_enabled=False: a developer's own ANTHROPIC_API_KEY must not reach these tests.
    return Settings(seed_run=False, assistant_questions_per_hour=3, assistant_enabled=False)


def live(app: FastAPI, *replies: object) -> ScriptedLLM:
    llm = ScriptedLLM(*replies)  # type: ignore[arg-type]
    app.state.assistant.llm = llm
    return llm


async def test_status_is_off_without_an_api_key(client: httpx.AsyncClient) -> None:
    r = await client.get("/api/v1/assistant")
    assert r.status_code == 200
    body = r.json()
    assert body["mode"] == "off"
    assert body["model"] is None
    assert body["suggestions"] and body["questions_per_hour"] == 3


async def test_chat_is_unavailable_without_an_api_key(client: httpx.AsyncClient) -> None:
    r = await client.post("/api/v1/chat", json=QUESTION)
    assert r.status_code == 503
    assert r.headers["content-type"].startswith("application/problem+json")
    assert "replay" in r.json()["detail"]


async def test_chat_streams_the_trace_and_the_answer(
    app: FastAPI, client: httpx.AsyncClient
) -> None:
    live(
        app, tool_reply(("get_station_data", {"station": "features"})), text_reply("Income leads.")
    )
    assert (await client.get("/api/v1/assistant")).json()["mode"] == "live"

    r = await client.post("/api/v1/chat", json=QUESTION)
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/event-stream")
    events = parse_sse(r.text)
    types = [e["type"] for e in events]
    assert types[0] == "run.started" and types[-1] == "run.ended"
    assert "answer.delta" in types and "span.started" in types and "span.ended" in types
    streamed = "".join(str(e["text"]) for e in events if e["type"] == "answer.delta")
    final = events[-1]["run"]
    assert isinstance(final, dict)
    assert final["kind"] == "chat" and final["status"] == "ok"
    assert final["result"]["answer"] == streamed == "Income leads."
    assert final["params"]["question"] == QUESTION["question"]

    # the run is stored like any other, so the flow viewer can open it
    trace = (await client.get(f"/api/v1/runs/{final['id']}/trace")).json()
    assert [s["name"] for s in trace["spans"] if s["parent_id"] is None] == [
        "retrieve_docs",
        "llm_call 1",
        "tool: get_station_data",
        "llm_call 2",
    ]


async def test_spend_is_recorded(app: FastAPI, client: httpx.AsyncClient) -> None:
    live(app, text_reply("Hi.", input_tokens=10_000, output_tokens=1_000))
    await client.post("/api/v1/chat", json=QUESTION)
    await app.state.assistant.wait_idle()  # the spend is written just after the answer ends
    ledger = app.state.assistant.ledger
    assert await ledger.spent() == pytest.approx(0.03)
    assert await ledger.questions() == 1


async def test_over_budget_switches_to_replay(app: FastAPI, client: httpx.AsyncClient) -> None:
    live(app, text_reply("unused"))
    await app.state.assistant.ledger.record(5.0, Usage(), day=today())

    assert (await client.get("/api/v1/assistant")).json()["mode"] == "replay"
    r = await client.post("/api/v1/chat", json=QUESTION)
    assert r.status_code == 503
    assert "budget" in r.json()["detail"]


async def test_yesterdays_spend_does_not_count(app: FastAPI, client: httpx.AsyncClient) -> None:
    live(app, text_reply("ok"))
    await app.state.assistant.ledger.record(5.0, Usage(), day=date(2000, 1, 1))
    assert (await client.get("/api/v1/assistant")).json()["mode"] == "live"


async def test_per_visitor_limit(app: FastAPI, client: httpx.AsyncClient) -> None:
    live(app, *(text_reply(f"answer {i}") for i in range(3)))
    for _ in range(3):
        assert (await client.post("/api/v1/chat", json=QUESTION)).status_code == 200
    r = await client.post("/api/v1/chat", json=QUESTION)
    assert r.status_code == 429
    assert int(r.headers["retry-after"]) > 0


@pytest.mark.parametrize(
    "body",
    [
        {"question": ""},
        {"question": "   "},
        {"question": "x" * 501},
        {"question": "ok", "history": [{"role": "assistant", "content": "starts wrong"}]},
        {"question": "ok", "history": [{"role": "user", "content": "no answer yet"}]},
        {"question": "ok", "extra": True},
    ],
)
async def test_invalid_questions_are_rejected(
    app: FastAPI, client: httpx.AsyncClient, body: dict[str, object]
) -> None:
    live(app, text_reply("unused"))
    assert (await client.post("/api/v1/chat", json=body)).status_code == 422


async def test_history_is_passed_to_the_model(app: FastAPI, client: httpx.AsyncClient) -> None:
    llm = live(app, text_reply("Yes."))
    history = [
        {"role": "user", "content": "What is R²?"},
        {"role": "assistant", "content": "A score."},
    ]
    await client.post("/api/v1/chat", json={"question": "Is 0.62 good?", "history": history})
    assert llm.requests[0]["messages"][:2] == history


async def test_the_answer_finishes_when_the_visitor_leaves(app: FastAPI) -> None:
    live(app, tool_reply(("get_station_data", {"station": "train"})), text_reply("Done."))
    service = app.state.assistant
    from glassbox_api.assistant.service import ChatRequest

    run_id = service.launch(ChatRequest(question="How does training work?"))
    await service.wait_idle()
    run = await app.state.tracer.store.get_run(run_id)
    assert run is not None and run.status == Status.OK
    assert run.result["answer"] == "Done."


async def test_a_failed_model_call_ends_the_run_with_an_error(
    app: FastAPI, client: httpx.AsyncClient
) -> None:
    live(app)  # the script is empty: the first model call fails
    events = parse_sse((await client.post("/api/v1/chat", json=QUESTION)).text)
    final = events[-1]["run"]
    assert isinstance(final, dict)
    assert final["status"] == "error" and final["error"]


async def test_unknown_showcase_is_404(client: httpx.AsyncClient) -> None:
    r = await client.get("/api/v1/assistant/showcase/nope")
    assert r.status_code == 404


async def test_spend_is_recorded_even_when_the_answer_fails(
    app: FastAPI, client: httpx.AsyncClient
) -> None:
    # The first model call succeeds and is paid for; the second fails (the script runs out).
    live(app, tool_reply(("get_station_data", {"station": "train"})))
    events = parse_sse((await client.post("/api/v1/chat", json=QUESTION)).text)
    final = events[-1]["run"]
    assert isinstance(final, dict) and final["status"] == "error"
    await app.state.assistant.wait_idle()  # the spend is written just after the answer ends
    ledger = app.state.assistant.ledger
    assert await ledger.spent() == pytest.approx(0.003)  # 1,200 in and 60 out on Sonnet 5.5
    assert await ledger.questions() == 1


async def test_the_stream_ends_if_the_answer_cannot_start(
    app: FastAPI, client: httpx.AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    live(app, text_reply("unused"))
    monkeypatch.setattr(chat_routes, "KEEP_ALIVE_SECONDS", 0.05)

    def broken(*args: object, **kwargs: object) -> None:
        raise RuntimeError("the database is down")

    monkeypatch.setattr(app.state.tracer, "run", broken)
    r = await asyncio.wait_for(client.post("/api/v1/chat", json=QUESTION), timeout=5)
    assert r.status_code == 200
    assert "run.ended" not in r.text
