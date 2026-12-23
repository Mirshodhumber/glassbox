import asyncio
from collections.abc import AsyncIterator
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from glassbox_api.runs_service import RunsService, StartRunRequest, TooManyActiveRunsError
from glassbox_api.tracing import Metric, Run, RunKind, Status, Trace, TraceEvent, Tracer
from glassbox_api.visitors import limit_live_runs

router = APIRouter(prefix="/runs", tags=["runs"])

KEEP_ALIVE_SECONDS = 15.0
PROBLEM: dict[int | str, dict[str, Any]] = {
    404: {"description": "Run not found (problem details)"},
}


class RunCreated(BaseModel):
    run_id: str


def get_tracer(request: Request) -> Tracer:
    tracer: Tracer = request.app.state.tracer
    return tracer


def get_runs_service(request: Request) -> RunsService:
    service: RunsService = request.app.state.runs
    return service


TracerDep = Annotated[Tracer, Depends(get_tracer)]


async def _require_run(tracer: Tracer, run_id: str) -> Run:
    run = await tracer.store.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")
    return run


@router.post(
    "",
    status_code=202,
    summary="Start a pipeline run",
    responses={
        429: {"description": "Too many runs, in progress or from this visitor (problem details)"}
    },
    dependencies=[Depends(limit_live_runs)],
)
async def create_run(
    body: StartRunRequest, service: Annotated[RunsService, Depends(get_runs_service)]
) -> RunCreated:
    try:
        run_id = await service.start(body)
    except TooManyActiveRunsError:
        raise HTTPException(
            status_code=429,
            detail="Too many runs in progress. Try again in a few seconds.",
            headers={"Retry-After": "5"},
        ) from None
    return RunCreated(run_id=run_id)


@router.get("", summary="Recent runs, newest first", responses=PROBLEM)
async def list_runs(
    request: Request,
    tracer: TracerDep,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    before: Annotated[
        str | None, Query(description="A run id: only list runs created before it.")
    ] = None,
) -> list[Run]:
    if before is not None:
        await _require_run(tracer, before)
    # Training runs hold only settings; the other kinds hold text a visitor typed.
    everything = request.app.state.settings.list_visitor_text
    return await tracer.store.list_runs(limit, before, None if everything else RunKind.TRAIN)


@router.get("/{run_id}", summary="A run's status and result", responses=PROBLEM)
async def get_run(run_id: str, tracer: TracerDep) -> Run:
    return await _require_run(tracer, run_id)


@router.get("/{run_id}/trace", summary="A run with all its spans", responses=PROBLEM)
async def get_trace(run_id: str, tracer: TracerDep) -> Trace:
    run = await _require_run(tracer, run_id)
    return Trace(run=run, spans=await tracer.store.get_spans(run_id))


@router.get(
    "/{run_id}/metrics",
    summary="A run's measurements per step (e.g. loss per epoch)",
    responses=PROBLEM,
)
async def get_metrics(
    run_id: str,
    tracer: TracerDep,
    name: Annotated[str | None, Query(max_length=64, description="Only this metric")] = None,
) -> list[Metric]:
    await _require_run(tracer, run_id)
    return await tracer.store.get_metrics(run_id, name=name)


def _sse(event: TraceEvent) -> str:
    return f"event: {event.type}\ndata: {event.model_dump_json()}\n\n"


async def _stream(tracer: Tracer, run_id: str) -> AsyncIterator[str]:
    # Subscribe before reading what's stored, so no event can fall between the two.
    async with tracer.bus.subscribe(run_id) as queue:
        run = await tracer.store.get_run(run_id)
        if run is None:
            return
        yield _sse(TraceEvent(type="run.started", run_id=run_id, run=run))
        started: set[str] = set()
        ended: set[str] = set()
        for span in await tracer.store.get_spans(run_id):
            done = span.status != Status.RUNNING
            (ended if done else started).add(span.id)
            yield _sse(
                TraceEvent(type="span.ended" if done else "span.started", run_id=run_id, span=span)
            )
        if run.status != Status.RUNNING:
            yield _sse(TraceEvent(type="run.ended", run_id=run_id, run=run))
            return
        while True:
            try:
                event = await asyncio.wait_for(queue.get(), timeout=KEEP_ALIVE_SECONDS)
            except TimeoutError:
                yield ": keep-alive\n\n"
                continue
            if event.type == "run.started":
                continue
            if event.span is not None:
                seen = ended if event.type == "span.ended" else started | ended
                if event.span.id in seen:
                    continue
                (ended if event.type == "span.ended" else started).add(event.span.id)
            yield _sse(event)
            if event.type == "run.ended":
                return


@router.get(
    "/{run_id}/events",
    summary="Live trace events (Server-Sent Events)",
    response_class=StreamingResponse,
    responses={
        200: {
            "description": "A stream of `TraceEvent` objects, one per `data:` line.",
            "model": TraceEvent,
            "content": {"text/event-stream": {}},
        },
        **PROBLEM,
    },
)
async def stream_events(run_id: str, tracer: TracerDep) -> StreamingResponse:
    await _require_run(tracer, run_id)
    return StreamingResponse(
        _stream(tracer, run_id),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
