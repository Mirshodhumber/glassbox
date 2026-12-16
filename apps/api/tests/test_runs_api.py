import asyncio
import json
import uuid
from collections.abc import AsyncIterator

import httpx
import pytest
from fastapi import FastAPI

from glassbox_api.config import Settings
from glassbox_api.main import create_app

TOP_LEVEL = ["load_data", "split", "scale_features", "train", "evaluate", "predict_example"]


@pytest.fixture
async def app(settings: Settings) -> AsyncIterator[FastAPI]:
    app = create_app(settings)
    yield app
    await app.state.runs.shutdown()


async def _start(client: httpx.AsyncClient, **params: object) -> str:
    r = await client.post("/api/v1/runs", json={"pipeline": "linear-regression", "params": params})
    assert r.status_code == 202, r.text
    run_id = r.json()["run_id"]
    assert isinstance(run_id, str)
    return run_id


async def _wait_done(client: httpx.AsyncClient, run_id: str) -> dict[str, object]:
    for _ in range(100):
        r = await client.get(f"/api/v1/runs/{run_id}")
        assert r.status_code == 200
        body: dict[str, object] = r.json()
        if body["status"] != "running":
            return body
        await asyncio.sleep(0.05)
    raise AssertionError("run did not finish")


def _parse_sse(text: str) -> list[dict[str, object]]:
    events = []
    for block in text.split("\n\n"):
        data = [line[6:] for line in block.splitlines() if line.startswith("data: ")]
        if data:
            events.append(json.loads("".join(data)))
    return events


async def test_run_completes_with_full_trace(client: httpx.AsyncClient) -> None:
    run_id = await _start(client)
    run = await _wait_done(client, run_id)
    assert run["status"] == "ok"
    assert run["kind"] == "train"

    trace = (await client.get(f"/api/v1/runs/{run_id}/trace")).json()
    assert trace["run"]["id"] == run_id
    assert [s["name"] for s in trace["spans"] if s["parent_id"] is None] == TOP_LEVEL


async def test_list_runs_newest_first(client: httpx.AsyncClient) -> None:
    first = await _start(client)
    await _wait_done(client, first)
    second = await _start(client)
    await _wait_done(client, second)
    ids = [r["id"] for r in (await client.get("/api/v1/runs?limit=2")).json()]
    assert ids == [second, first]


async def test_unknown_pipeline_is_422(client: httpx.AsyncClient) -> None:
    r = await client.post("/api/v1/runs", json={"pipeline": "nope"})
    assert r.status_code == 422
    assert r.headers["content-type"].startswith("application/problem+json")


async def test_bad_param_names_the_field(client: httpx.AsyncClient) -> None:
    r = await client.post(
        "/api/v1/runs", json={"pipeline": "linear-regression", "params": {"epochs": 0}}
    )
    assert r.status_code == 422
    locs = [err["loc"] for err in r.json()["errors"]]
    assert ["body", "params", "epochs"] in locs


@pytest.mark.parametrize("suffix", ["", "/trace", "/events"])
async def test_unknown_run_is_404_problem(client: httpx.AsyncClient, suffix: str) -> None:
    r = await client.get(f"/api/v1/runs/{uuid.uuid4().hex}{suffix}")
    assert r.status_code == 404
    assert r.headers["content-type"].startswith("application/problem+json")
    assert r.json()["detail"] == "Run not found"


async def test_events_after_finish_replay_then_close(client: httpx.AsyncClient) -> None:
    run_id = await _start(client)
    await _wait_done(client, run_id)
    r = await client.get(f"/api/v1/runs/{run_id}/events")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/event-stream")
    events = _parse_sse(r.text)
    assert events[0]["type"] == "run.started"
    assert events[-1]["type"] == "run.ended"
    names = [e["span"]["name"] for e in events if e["type"] == "span.ended"]  # type: ignore[index]
    assert [n for n in names if n in TOP_LEVEL] == TOP_LEVEL


async def test_events_while_running_stream_live_without_duplicates(
    client: httpx.AsyncClient,
) -> None:
    run_id = await _start(client, epochs=20, pace_ms=20)
    r = await client.get(f"/api/v1/runs/{run_id}/events")
    events = _parse_sse(r.text)
    assert events[-1]["type"] == "run.ended"
    ended = [e["span"]["id"] for e in events if e["type"] == "span.ended"]  # type: ignore[index]
    assert len(ended) == len(set(ended))
    trace = (await client.get(f"/api/v1/runs/{run_id}/trace")).json()
    assert set(ended) == {s["id"] for s in trace["spans"]}


@pytest.mark.parametrize("settings", [Settings(max_active_runs=1)])
async def test_too_many_active_runs_is_429(client: httpx.AsyncClient, settings: Settings) -> None:
    await _start(client, epochs=500, pace_ms=500)
    r = await client.post("/api/v1/runs", json={"pipeline": "linear-regression"})
    assert r.status_code == 429
    assert r.headers["content-type"].startswith("application/problem+json")
