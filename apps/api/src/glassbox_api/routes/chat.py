import asyncio
import uuid
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse

from glassbox_api.assistant.service import (
    AssistantService,
    AssistantStatus,
    AssistantUnavailableError,
    BusyError,
    ChatRequest,
    RateLimitedError,
)
from glassbox_api.assistant.showcase import showcase_trace
from glassbox_api.config import Settings
from glassbox_api.tracing import Trace, TraceEvent

router = APIRouter(tags=["assistant"])

KEEP_ALIVE_SECONDS = 15.0


def get_assistant(request: Request) -> AssistantService:
    service: AssistantService = request.app.state.assistant
    return service


AssistantDep = Annotated[AssistantService, Depends(get_assistant)]


def visitor_key(request: Request) -> str:
    """Who is asking, for the per-visitor limit.

    The client address, taken from X-Forwarded-For only as far as proxies are trusted.
    """
    settings: Settings = request.app.state.settings
    hops = settings.trusted_proxy_hops
    if hops > 0:
        forwarded = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",")]
        forwarded = [p for p in forwarded if p]
        if len(forwarded) >= hops:
            return forwarded[-hops]
    return request.client.host if request.client else "unknown"


@router.get("/assistant", summary="Whether the assistant is answering live, and what to ask it")
async def assistant_status(service: AssistantDep) -> AssistantStatus:
    return await service.status()


@router.get(
    "/assistant/showcase/{slug}",
    summary="A recorded answer's full trace, for replay mode",
    responses={404: {"description": "No recorded answer with that slug (problem details)"}},
)
async def get_showcase(slug: str) -> Trace:
    trace = showcase_trace(slug)
    if trace is None:
        raise HTTPException(status_code=404, detail="No recorded answer with that name")
    return trace


def _sse(event: TraceEvent) -> str:
    return f"event: {event.type}\ndata: {event.model_dump_json(exclude_none=True)}\n\n"


@router.post(
    "/chat",
    summary="Ask a question: streams the answer's trace and text as Server-Sent Events",
    response_class=StreamingResponse,
    responses={
        200: {
            "content": {"text/event-stream": {}},
            "description": "TraceEvent objects, one per `data:` line, until `run.ended`. "
            "`answer.delta` events carry the answer's text as it is written.",
        },
        429: {"description": "Too many questions from this visitor, or too many at once"},
        503: {"description": "Live answers are off or today's budget is spent; use replays"},
    },
)
async def chat(body: ChatRequest, request: Request, service: AssistantDep) -> StreamingResponse:
    try:
        await service.admit(visitor_key(request))
    except AssistantUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from None
    except RateLimitedError as exc:
        raise HTTPException(
            status_code=429,
            detail="That's a lot of questions. Take a breather and try again soon.",
            headers={"Retry-After": str(exc.retry_after)},
        ) from None
    except BusyError:
        raise HTTPException(
            status_code=429,
            detail="The assistant is answering other visitors. Try again in a few seconds.",
            headers={"Retry-After": "5"},
        ) from None

    run_id = uuid.uuid4().hex

    async def stream() -> AsyncIterator[str]:
        # Subscribe before the answer starts, so not one event is missed. If the visitor leaves,
        # this generator stops; the answer keeps going and is recorded in full.
        async with service.tracer.bus.subscribe(run_id) as queue:
            service.launch(body, run_id)
            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=KEEP_ALIVE_SECONDS)
                except TimeoutError:
                    if not service.running(run_id):
                        return  # the answer ended without a trace (it could not even start)
                    yield ": keep-alive\n\n"
                    continue
                yield _sse(event)
                if event.type == "run.ended":
                    return

    return StreamingResponse(
        stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"}
    )
