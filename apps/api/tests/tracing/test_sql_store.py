from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncEngine

from glassbox_api.tracing.models import Metric, Run, RunKind, Span, SpanType, Status
from glassbox_api.tracing.sql_store import INTERRUPTED, SqlTraceStore

T0 = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)


def _run(run_id: str, status: Status = Status.OK, minute: int = 0) -> Run:
    return Run(
        id=run_id,
        kind=RunKind.TRAIN,
        name=run_id,
        status=status,
        params={"epochs": 3},
        started_at=T0 + timedelta(minutes=minute),
    )


def _span(span_id: str, run_id: str) -> Span:
    return Span(
        id=span_id,
        run_id=run_id,
        name=span_id,
        type=SpanType.DATA,
        status=Status.OK,
        started_at=T0,  # same instant on purpose: order must not depend on timestamps
        attributes={"rows": 5, "nested": {"a": [1, 2]}},
    )


async def test_list_runs_newest_first(engine: AsyncEngine) -> None:
    store = SqlTraceStore(engine, max_runs=10)
    for i, rid in enumerate(("a", "b", "c")):
        await store.save_run(_run(rid, minute=i))
    assert [r.id for r in await store.list_runs(limit=2)] == ["c", "b"]


async def test_updating_a_run_keeps_its_position(engine: AsyncEngine) -> None:
    store = SqlTraceStore(engine, max_runs=10)
    await store.save_run(_run("a", Status.RUNNING))
    await store.save_run(_run("b"))
    await store.save_run(_run("a", Status.OK).model_copy(update={"result": {"r2": 0.6}}))
    assert [r.id for r in await store.list_runs(limit=10)] == ["b", "a"]
    run = await store.get_run("a")
    assert run is not None
    assert run.status == Status.OK
    assert run.result == {"r2": 0.6}
    assert run.params == {"epochs": 3}


async def test_datetimes_come_back_timezone_aware_utc(engine: AsyncEngine) -> None:
    store = SqlTraceStore(engine, max_runs=10)
    await store.save_run(_run("a").model_copy(update={"ended_at": T0 + timedelta(seconds=2)}))
    await store.save_span(_span("s1", "a"))
    run = await store.get_run("a")
    assert run is not None
    assert run.started_at == T0
    assert run.started_at.tzinfo is not None
    assert run.ended_at is not None and run.ended_at.utcoffset() == timedelta(0)
    (span,) = await store.get_spans("a")
    assert span.started_at.tzinfo is not None


async def test_oldest_finished_run_is_evicted_with_spans_and_metrics(engine: AsyncEngine) -> None:
    store = SqlTraceStore(engine, max_runs=2)
    await store.save_run(_run("a"))
    await store.save_span(_span("s1", "a"))
    await store.save_metrics("a", [Metric(name="loss", step=1, value=0.5)])
    await store.save_run(_run("b", minute=1))
    await store.save_run(_run("c", minute=2))
    assert await store.get_run("a") is None
    assert await store.get_spans("a") == []
    assert await store.get_metrics("a") == []
    assert {r.id for r in await store.list_runs(limit=10)} == {"b", "c"}


async def test_running_runs_are_evicted_last(engine: AsyncEngine) -> None:
    store = SqlTraceStore(engine, max_runs=2)
    await store.save_run(_run("a", Status.RUNNING))
    await store.save_run(_run("b", minute=1))
    await store.save_run(_run("c", minute=2))
    assert await store.get_run("a") is not None
    assert await store.get_run("b") is None


async def test_spans_keep_creation_order_and_updates_replace(engine: AsyncEngine) -> None:
    store = SqlTraceStore(engine, max_runs=2)
    await store.save_run(_run("a"))
    for sid in ("s1", "s2", "s3"):
        await store.save_span(_span(sid, "a"))
    await store.save_span(_span("s1", "a").model_copy(update={"status": Status.ERROR}))
    spans = await store.get_spans("a")
    assert [s.id for s in spans] == ["s1", "s2", "s3"]
    assert spans[0].status == Status.ERROR
    assert spans[1].attributes == {"rows": 5, "nested": {"a": [1, 2]}}


async def test_span_for_unknown_run_is_dropped(engine: AsyncEngine) -> None:
    store = SqlTraceStore(engine, max_runs=2)
    await store.save_span(_span("s1", "ghost"))
    assert await store.get_spans("ghost") == []


async def test_metrics_round_trip_in_step_order_and_filter_by_name(engine: AsyncEngine) -> None:
    store = SqlTraceStore(engine, max_runs=2)
    await store.save_run(_run("a"))
    await store.save_metrics(
        "a",
        [
            Metric(name="val_loss", step=2, value=0.4),
            Metric(name="train_loss", step=2, value=0.3),
            Metric(name="val_loss", step=1, value=0.9),
            Metric(name="train_loss", step=1, value=0.8),
        ],
    )
    assert [(m.name, m.step) for m in await store.get_metrics("a")] == [
        ("train_loss", 1),
        ("train_loss", 2),
        ("val_loss", 1),
        ("val_loss", 2),
    ]
    assert [m.value for m in await store.get_metrics("a", name="val_loss")] == [0.9, 0.4]


async def test_ping_reports_a_working_database(engine: AsyncEngine) -> None:
    assert await SqlTraceStore(engine, max_runs=2).ping() is True


async def test_list_runs_before_cursor(engine: AsyncEngine) -> None:
    store = SqlTraceStore(engine, max_runs=10)
    for i, rid in enumerate(("a", "b", "c")):
        await store.save_run(_run(rid, minute=i))
    assert [r.id for r in await store.list_runs(limit=10, before="c")] == ["b", "a"]
    assert [r.id for r in await store.list_runs(limit=1, before="b")] == ["a"]
    assert await store.list_runs(limit=10, before="a") == []


async def test_fail_interrupted_closes_running_runs_and_spans(engine: AsyncEngine) -> None:
    store = SqlTraceStore(engine, max_runs=10)
    await store.save_run(_run("a", Status.RUNNING))
    await store.save_run(_run("b"))
    done = _span("s1", "a").model_copy(
        update={"ended_at": T0 + timedelta(seconds=2), "duration_ms": 2000.0}
    )
    await store.save_span(done)
    await store.save_span(
        _span("s2", "a").model_copy(
            update={"status": Status.RUNNING, "started_at": T0 + timedelta(seconds=3)}
        )
    )

    assert await store.fail_interrupted() == 1

    run = await store.get_run("a")
    assert run is not None
    assert run.status == Status.ERROR
    assert run.error == INTERRUPTED
    # It stopped somewhere after its last recorded moment; that is the honest end to show.
    assert run.ended_at == T0 + timedelta(seconds=3)
    assert run.duration_ms == 3000.0
    by_id = {s.id: s for s in await store.get_spans("a")}
    assert by_id["s1"].status == Status.OK
    assert by_id["s2"].status == Status.ERROR
    assert by_id["s2"].ended_at == T0 + timedelta(seconds=3)
    other = await store.get_run("b")
    assert other is not None and other.status == Status.OK
    assert await store.fail_interrupted() == 0
