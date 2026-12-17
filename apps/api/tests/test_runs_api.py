import asyncio
import time
import json
import uuid
from datetime import UTC, datetime

import httpx
import pytest
from fastapi import FastAPI

from glassbox_api.config import Settings
from glassbox_api.main import lifespan
from glassbox_api.tracing import Run, RunKind, Status

TOP_LEVEL = [
    "load_data",
    "clean",
    "engineer_features",
    "split",
    "scale_features",
    "train",
    "evaluate",
    "predict_example",
]


async def _start(client: httpx.AsyncClient, **params: object) -> str:
    r = await client.post("/api/v1/runs", json={"pipeline": "house-prices", "params": params})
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
        "/api/v1/runs", json={"pipeline": "house-prices", "params": {"epochs": 0}}
    )
    assert r.status_code == 422
    locs = [err["loc"] for err in r.json()["errors"]]
    assert ["body", "house-prices", "params", "epochs"] in locs


@pytest.mark.parametrize("suffix", ["", "/trace", "/events", "/metrics"])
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
    r = await client.post("/api/v1/runs", json={"pipeline": "house-prices"})
    assert r.status_code == 429
    assert r.headers["content-type"].startswith("application/problem+json")


async def test_metrics_endpoint_returns_every_epoch(client: httpx.AsyncClient) -> None:
    run_id = await _start(client, epochs=12)
    await _wait_done(client, run_id)
    r = await client.get(f"/api/v1/runs/{run_id}/metrics", params={"name": "val_loss"})
    assert r.status_code == 200
    body = r.json()
    assert [m["step"] for m in body] == list(range(1, 13))
    assert {m["name"] for m in body} == {"val_loss"}
    everything = (await client.get(f"/api/v1/runs/{run_id}/metrics")).json()
    assert len(everything) == 24


async def test_list_runs_before_cursor(client: httpx.AsyncClient) -> None:
    ids = []
    for _ in range(3):
        ids.append(await _start(client, epochs=1))
        await _wait_done(client, ids[-1])
    r = await client.get(f"/api/v1/runs?before={ids[2]}")
    assert r.status_code == 200
    assert [run["id"] for run in r.json()] == [ids[1], ids[0]]


async def test_list_runs_unknown_cursor_is_404(client: httpx.AsyncClient) -> None:
    r = await client.get("/api/v1/runs?before=nope")
    assert r.status_code == 404
    assert r.headers["content-type"].startswith("application/problem+json")


async def test_startup_records_a_first_run_on_an_empty_store(app: FastAPI) -> None:
    async with lifespan(app):
        listed = await app.state.tracer.store.list_runs(10)
        assert len(listed) == 1
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
            run = await _wait_done(c, listed[0].id)
    assert run["status"] == "ok"
    assert run["params"]["pace_ms"] == 0


async def test_startup_records_nothing_when_runs_exist(
    app: FastAPI, client: httpx.AsyncClient
) -> None:
    existing = await _start(client, epochs=1)
    await _wait_done(client, existing)
    async with lifespan(app):
        assert [r.id for r in await app.state.tracer.store.list_runs(10)] == [existing]


async def test_startup_closes_interrupted_runs(app: FastAPI) -> None:
    store = app.state.tracer.store
    stuck = Run(
        id="stuck",
        kind=RunKind.TRAIN,
        name="stuck",
        status=Status.RUNNING,
        started_at=datetime(2026, 12, 16, tzinfo=UTC),
    )
    await store.save_run(stuck)
    async with lifespan(app):
        run = await store.get_run("stuck")
    assert run is not None
    assert run.status == Status.ERROR


async def test_a_digits_run_trains_and_finishes(client: httpx.AsyncClient) -> None:
    r = await client.post(
        "/api/v1/runs", json={"pipeline": "digits", "params": {"epochs": 1, "pace_ms": 0}}
    )
    assert r.status_code == 202, r.text
    run_id = r.json()["run_id"]
    for _ in range(300):
        body = (await client.get(f"/api/v1/runs/{run_id}")).json()
        if body["status"] != "running":
            break
        await asyncio.sleep(0.05)
    assert body["status"] == "ok", body
    assert body["name"] == "Read handwritten digits · small CNN"
    assert body["result"]["accuracy"] >= 0.85


async def test_digits_params_belong_to_digits(client: httpx.AsyncClient) -> None:
    r = await client.post("/api/v1/runs", json={"pipeline": "digits", "params": {"epochs": 150}})
    assert r.status_code == 422


async def test_the_server_keeps_answering_while_digits_train(client: httpx.AsyncClient) -> None:
    r = await client.post(
        "/api/v1/runs", json={"pipeline": "digits", "params": {"epochs": 1, "pace_ms": 0}}
    )
    run_id = r.json()["run_id"]
    # If training ran on the event loop, a short timer would fire late by a whole training stretch.
    worst_lag = 0.0
    status = "running"
    while status == "running":
        started = time.perf_counter()
        await asyncio.sleep(0.02)
        worst_lag = max(worst_lag, time.perf_counter() - started - 0.02)
        status = (await client.get(f"/api/v1/runs/{run_id}")).json()["status"]
    assert status == "ok"
    assert worst_lag < 0.15, f"the event loop stalled for {worst_lag:.2f}s behind training"
