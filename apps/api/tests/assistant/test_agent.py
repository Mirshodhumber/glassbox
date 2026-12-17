import pytest
from sqlalchemy.ext.asyncio import AsyncEngine

from glassbox_api.assistant.agent import MAX_MODEL_CALLS, answer
from glassbox_api.assistant.tools import TOOLS
from glassbox_api.tracing.events import EventBus
from glassbox_api.tracing.models import RunKind, Span, SpanType, Status
from glassbox_api.tracing.recorder import Tracer
from glassbox_api.tracing.sql_store import SqlTraceStore

from .fakes import ScriptedLLM, text_reply, tool_reply


@pytest.fixture
def store(engine: AsyncEngine) -> SqlTraceStore:
    return SqlTraceStore(engine, max_runs=10)


@pytest.fixture
def tracer(store: SqlTraceStore) -> Tracer:
    return Tracer(store, EventBus())


async def ask(tracer: Tracer, llm: ScriptedLLM, question: str = "Why is income so important?"):
    pieces: list[str] = []

    async def on_text(text: str) -> None:
        pieces.append(text)

    async with tracer.run(RunKind.CHAT, "test") as run:
        result = (await answer(question, [], run, llm, TOOLS, tracer.store, on_text)).result()
    spans = await tracer.store.get_spans(run.id)
    return result, spans, "".join(pieces)


def names(spans: list[Span]) -> list[str]:
    return [s.name for s in spans if s.parent_id is None]


async def test_text_only_answer(tracer: Tracer) -> None:
    llm = ScriptedLLM(text_reply("Income is the strongest clue."))
    result, spans, streamed = await ask(tracer, llm)

    assert names(spans) == ["retrieve_docs", "llm_call 1"]
    assert [s.type for s in spans] == [SpanType.RETRIEVAL, SpanType.LLM]
    assert streamed == result["answer"] == "Income is the strongest clue."
    assert result["model_calls"] == 1 and result["stop_reason"] == "end_turn"
    assert result["input_tokens"] == 1000 and result["output_tokens"] == 100
    assert result["cost_usd"] == pytest.approx(0.003)
    # the retrieved passages travel with the question
    first_user = llm.requests[0]["messages"][-1]["content"]
    assert "<passage" in first_user and "Why is income so important?" in first_user
    assert spans[0].attributes["chunks"] == len(result["sources"])


async def test_tool_call_then_answer(tracer: Tracer) -> None:
    llm = ScriptedLLM(
        tool_reply(("explain_prediction", {"median_income": 8.0}), text="Let me check."),
        text_reply("About $300k, mostly from income."),
    )
    result, spans, streamed = await ask(tracer, llm)

    assert names(spans) == ["retrieve_docs", "llm_call 1", "tool: explain_prediction", "llm_call 2"]
    tool = next(s for s in spans if s.name == "tool: explain_prediction")
    nested = [s for s in spans if s.parent_id == tool.id]
    assert [s.name for s in nested] == ["model.predict"] and nested[0].type == SpanType.PREDICT
    assert tool.status == Status.OK and tool.type == SpanType.TOOL
    # the tool result went back to the model with the right id
    results = llm.requests[1]["messages"][-1]["content"]
    assert results[0]["type"] == "tool_result" and results[0]["tool_use_id"] == "toolu_0"
    assert "price" in results[0]["content"]
    assert streamed == "Let me check.\n\nAbout $300k, mostly from income."
    assert result["answer"] == streamed
    assert result["tool_calls"] == ["explain_prediction"]
    assert result["input_tokens"] == 2200


async def test_invalid_tool_input_is_reported_to_the_model(tracer: Tracer) -> None:
    llm = ScriptedLLM(
        tool_reply(("explain_prediction", {"median_income": 99})),
        text_reply("That income is outside the data."),
    )
    result, spans, _ = await ask(tracer, llm)

    tool = next(s for s in spans if s.name.startswith("tool:"))
    assert tool.status == Status.ERROR and tool.error
    sent = llm.requests[1]["messages"][-1]["content"][0]
    assert sent["is_error"] is True
    assert result["answer"] == "That income is outside the data."


async def test_unknown_tool_and_case_tolerance(tracer: Tracer) -> None:
    llm = ScriptedLLM(
        tool_reply(("delete_everything", {}), ("Get_Station_Data", {"station": "train"})),
        text_reply("Done."),
    )
    _, spans, _ = await ask(tracer, llm)

    unknown, known = (s for s in spans if s.name.startswith("tool:"))
    assert unknown.status == Status.ERROR and "Unknown tool" in (unknown.error or "")
    assert known.name == "tool: get_station_data" and known.status == Status.OK
    sent = llm.requests[1]["messages"][-1]["content"]
    assert sent[0]["is_error"] is True and not sent[1].get("is_error")


async def test_refusal_ends_politely(tracer: Tracer) -> None:
    llm = ScriptedLLM(text_reply("", stop_reason="refusal"))
    result, _, streamed = await ask(tracer, llm)
    assert result["stop_reason"] == "refusal"
    assert "can't help with that" in result["answer"]
    assert streamed == result["answer"]


async def test_model_calls_are_capped(tracer: Tracer) -> None:
    looping = [
        tool_reply(("get_station_data", {"station": "data"})) for _ in range(MAX_MODEL_CALLS)
    ]
    llm = ScriptedLLM(*looping)
    result, spans, _ = await ask(tracer, llm)
    assert sum(s.type == SpanType.LLM for s in spans) == MAX_MODEL_CALLS
    assert result["stop_reason"] == "step_limit"
    assert "step limit" in result["answer"]


async def test_history_is_sent_before_the_question(tracer: Tracer) -> None:
    llm = ScriptedLLM(text_reply("Yes."))
    pieces: list[str] = []

    async def on_text(text: str) -> None:
        pieces.append(text)

    history = [
        {"role": "user", "content": "What is R²?"},
        {"role": "assistant", "content": "A score."},
    ]
    async with tracer.run(RunKind.CHAT, "test") as run:
        await answer("Is 0.62 good?", history, run, llm, TOOLS, tracer.store, on_text)
    sent = llm.requests[0]["messages"]
    assert sent[0] == {"role": "user", "content": "What is R²?"}
    assert sent[1] == {"role": "assistant", "content": "A score."}
    assert sent[2]["role"] == "user" and "Is 0.62 good?" in sent[2]["content"]
