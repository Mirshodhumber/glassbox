from datetime import UTC, datetime

from glassbox_api.tracing.models import Run, RunKind, Span, SpanType, Status
from glassbox_api.tracing.store import InMemoryTraceStore


def _run(run_id: str, status: Status = Status.OK) -> Run:
    return Run(
        id=run_id, kind=RunKind.TRAIN, name=run_id, status=status, started_at=datetime.now(UTC)
    )


def _span(span_id: str, run_id: str) -> Span:
    return Span(
        id=span_id,
        run_id=run_id,
        name=span_id,
        type=SpanType.DATA,
        status=Status.OK,
        started_at=datetime.now(UTC),
    )


async def test_list_runs_newest_first() -> None:
    store = InMemoryTraceStore(max_runs=10)
    for rid in ("a", "b", "c"):
        await store.save_run(_run(rid))
    assert [r.id for r in await store.list_runs(limit=2)] == ["c", "b"]


async def test_updating_a_run_keeps_its_position() -> None:
    store = InMemoryTraceStore(max_runs=10)
    await store.save_run(_run("a", Status.RUNNING))
    await store.save_run(_run("b"))
    await store.save_run(_run("a", Status.OK))
    assert [r.id for r in await store.list_runs(limit=10)] == ["b", "a"]
    run = await store.get_run("a")
    assert run is not None and run.status == Status.OK


async def test_oldest_finished_run_is_evicted_with_its_spans() -> None:
    store = InMemoryTraceStore(max_runs=2)
    await store.save_run(_run("a"))
    await store.save_span(_span("s1", "a"))
    await store.save_run(_run("b"))
    await store.save_run(_run("c"))
    assert await store.get_run("a") is None
    assert await store.get_spans("a") == []
    assert {r.id for r in await store.list_runs(limit=10)} == {"b", "c"}


async def test_running_runs_are_evicted_last() -> None:
    store = InMemoryTraceStore(max_runs=2)
    await store.save_run(_run("a", Status.RUNNING))
    await store.save_run(_run("b"))
    await store.save_run(_run("c"))
    assert await store.get_run("a") is not None
    assert await store.get_run("b") is None


async def test_spans_keep_start_order_and_updates_replace() -> None:
    store = InMemoryTraceStore(max_runs=2)
    await store.save_run(_run("a"))
    await store.save_span(_span("s1", "a"))
    await store.save_span(_span("s2", "a"))
    await store.save_span(_span("s1", "a").model_copy(update={"status": Status.ERROR}))
    spans = await store.get_spans("a")
    assert [s.id for s in spans] == ["s1", "s2"]
    assert spans[0].status == Status.ERROR


async def test_span_for_unknown_run_is_dropped() -> None:
    store = InMemoryTraceStore(max_runs=2)
    await store.save_span(_span("s1", "ghost"))
    assert await store.get_spans("ghost") == []
