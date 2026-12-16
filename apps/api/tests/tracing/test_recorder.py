import pytest

from glassbox_api.tracing.events import EventBus
from glassbox_api.tracing.models import RunKind, SpanType, Status, TraceEvent
from glassbox_api.tracing.recorder import Tracer
from glassbox_api.tracing.store import InMemoryTraceStore


@pytest.fixture
def store() -> InMemoryTraceStore:
    return InMemoryTraceStore(max_runs=10)


@pytest.fixture
def bus() -> EventBus:
    return EventBus()


@pytest.fixture
def tracer(store: InMemoryTraceStore, bus: EventBus) -> Tracer:
    return Tracer(store, bus)


async def test_nested_spans_record_parent_and_timing(
    tracer: Tracer, store: InMemoryTraceStore
) -> None:
    async with tracer.run(RunKind.TRAIN, "demo", {"epochs": 3}) as run:
        async with run.span("outer", SpanType.TRAIN, input={"x": 1}) as outer:
            async with run.span("inner", SpanType.EVAL) as inner:
                inner.set_attribute("loss", 0.5)
                inner.set_output([1, 2, 3])
            outer.set_output("done")
        run.set_result({"r2": 0.9})

    saved = await store.get_run(run.id)
    assert saved is not None
    assert saved.status == Status.OK
    assert saved.span_count == 2
    assert saved.params == {"epochs": 3}
    assert saved.result == {"r2": 0.9}
    assert saved.duration_ms is not None and saved.duration_ms >= 0

    spans = {s.name: s for s in await store.get_spans(run.id)}
    assert spans["outer"].parent_id is None
    assert spans["inner"].parent_id == spans["outer"].id
    assert spans["inner"].attributes == {"loss": 0.5}
    assert spans["inner"].output_preview == "[1, 2, 3]"
    assert spans["outer"].input_preview == '{"x": 1}'
    for span in spans.values():
        assert span.status == Status.OK
        assert span.duration_ms is not None and span.duration_ms >= 0
        assert span.ended_at is not None


async def test_error_marks_span_and_run_and_reraises(
    tracer: Tracer, store: InMemoryTraceStore
) -> None:
    with pytest.raises(ValueError, match="bad data"):
        async with tracer.run(RunKind.TRAIN, "demo") as run:
            async with run.span("load", SpanType.DATA):
                raise ValueError("bad data")

    saved = await store.get_run(run.id)
    assert saved is not None and saved.status == Status.ERROR
    assert saved.error == "ValueError: bad data"
    (span,) = await store.get_spans(run.id)
    assert span.status == Status.ERROR
    assert span.error == "ValueError: bad data"


async def test_events_arrive_in_order(tracer: Tracer, bus: EventBus) -> None:
    received: list[TraceEvent] = []
    async with bus.subscribe("fixed-id") as queue:
        async with tracer.run(RunKind.TRAIN, "demo", run_id="fixed-id") as run:
            async with run.span("outer", SpanType.TRAIN), run.span("inner", SpanType.EVAL):
                pass
        while not queue.empty():
            received.append(queue.get_nowait())

    assert [e.type for e in received] == [
        "run.started",
        "span.started",
        "span.started",
        "span.ended",
        "span.ended",
        "run.ended",
    ]
    assert received[1].span is not None and received[1].span.name == "outer"
    assert received[-1].run is not None and received[-1].run.status == Status.OK


async def test_unsubscribed_queues_get_nothing(tracer: Tracer, bus: EventBus) -> None:
    async with bus.subscribe("other-run") as queue:
        async with tracer.run(RunKind.TRAIN, "demo"):
            pass
        assert queue.empty()
