"""Record pipeline steps as spans while they run.

async with tracer.run(RunKind.TRAIN, "house prices") as run:
    async with run.span("load_data", SpanType.DATA) as step:
        step.set_output({"rows": 300})
"""

import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from contextvars import ContextVar
from datetime import UTC, datetime

from pydantic import JsonValue

from glassbox_api.tracing.events import EventBus
from glassbox_api.tracing.models import Metric, Run, RunKind, Span, SpanType, Status, TraceEvent
from glassbox_api.tracing.preview import make_preview
from glassbox_api.tracing.sql_store import TraceStore

_current_span: ContextVar[str | None] = ContextVar("current_span", default=None)
_ERROR_LIMIT = 500


def _now() -> datetime:
    return datetime.now(UTC)


def _describe(exc: BaseException) -> str:
    return f"{type(exc).__name__}: {exc}"[:_ERROR_LIMIT]


def _elapsed_ms(started: float) -> float:
    return round((time.perf_counter() - started) * 1000, 3)


class SpanHandle:
    """What a pipeline step uses to attach its output and metrics to its span."""

    def __init__(self, span: Span) -> None:
        self._span = span

    @property
    def id(self) -> str:
        return self._span.id

    def set_output(self, value: object) -> None:
        self._span.output_preview = make_preview(value)

    def set_attribute(self, key: str, value: JsonValue) -> None:
        self._span.attributes[key] = value


class RunHandle:
    def __init__(self, tracer: "Tracer", run: Run) -> None:
        self._tracer = tracer
        self._run = run
        self.metrics: list[Metric] = []

    @property
    def id(self) -> str:
        return self._run.id

    def set_result(self, result: dict[str, JsonValue]) -> None:
        self._run.result = result

    def record_metric(self, name: str, step: int, value: float) -> None:
        """Buffer a measurement; all of a run's metrics are saved together when it ends."""
        self.metrics.append(Metric(name=name, step=step, value=value))

    @asynccontextmanager
    async def span(
        self, name: str, type: SpanType, input: object = None
    ) -> AsyncIterator[SpanHandle]:
        span = Span(
            id=uuid.uuid4().hex,
            run_id=self._run.id,
            parent_id=_current_span.get(),
            name=name,
            type=type,
            status=Status.RUNNING,
            started_at=_now(),
            input_preview=make_preview(input),
        )
        self._run.span_count += 1
        await self._tracer._emit_span("span.started", span)
        token = _current_span.set(span.id)
        started = time.perf_counter()
        try:
            yield SpanHandle(span)
        except BaseException as exc:
            span.status = Status.ERROR
            span.error = _describe(exc)
            raise
        else:
            span.status = Status.OK
        finally:
            _current_span.reset(token)
            span.ended_at = _now()
            span.duration_ms = _elapsed_ms(started)
            await self._tracer._emit_span("span.ended", span)


class Tracer:
    def __init__(self, store: TraceStore, bus: EventBus) -> None:
        self.store = store
        self.bus = bus

    @asynccontextmanager
    async def run(
        self,
        kind: RunKind,
        name: str,
        params: dict[str, JsonValue] | None = None,
        run_id: str | None = None,
    ) -> AsyncIterator[RunHandle]:
        run = Run(
            id=run_id or uuid.uuid4().hex,
            kind=kind,
            name=name,
            status=Status.RUNNING,
            params=params or {},
            started_at=_now(),
        )
        await self._emit_run("run.started", run)
        token = _current_span.set(None)
        started = time.perf_counter()
        handle = RunHandle(self, run)
        try:
            yield handle
        except BaseException as exc:
            run.status = Status.ERROR
            run.error = _describe(exc)
            raise
        else:
            run.status = Status.OK
        finally:
            _current_span.reset(token)
            run.ended_at = _now()
            run.duration_ms = _elapsed_ms(started)
            await self.store.save_metrics(run.id, handle.metrics)
            await self._emit_run("run.ended", run)

    async def _emit_span(self, event_type: str, span: Span) -> None:
        snapshot = span.model_copy(deep=True)
        await self.store.save_span(snapshot)
        self.bus.publish(
            TraceEvent.model_validate({"type": event_type, "run_id": span.run_id, "span": snapshot})
        )

    async def _emit_run(self, event_type: str, run: Run) -> None:
        snapshot = run.model_copy(deep=True)
        await self.store.save_run(snapshot)
        self.bus.publish(
            TraceEvent.model_validate({"type": event_type, "run_id": run.id, "run": snapshot})
        )
