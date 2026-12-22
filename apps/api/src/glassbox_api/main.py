import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from glassbox_api import __version__
from glassbox_api.assistant.service import AssistantService, make_llm
from glassbox_api.assistant.usage import UsageLedger
from glassbox_api.config import Settings
from glassbox_api.db import create_engine, migrate
from glassbox_api.errors import install_error_handlers
from glassbox_api.journeys.house_prices.pipeline import HousePricesParams
from glassbox_api.journeys.registry import JOURNEYS
from glassbox_api.middleware import REQUEST_ID_HEADER, RequestIdMiddleware
from glassbox_api.routes import chat, health, journeys, predict, runs
from glassbox_api.runs_service import HousePricesRun, RunsService, StartRunRequest
from glassbox_api.tracing import EventBus, SqlTraceStore, Tracer
from glassbox_api.visitors import RateLimiter

API_PREFIX = "/api/v1"


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    if app.state.settings.auto_migrate:
        await migrate(app.state.engine)
    # Load the reference models now, so the first visitor to a station doesn't wait.
    for entry in JOURNEYS.values():
        await asyncio.to_thread(entry.warm_up)
    store = app.state.tracer.store
    await store.fail_interrupted()
    if app.state.settings.seed_run and not await store.list_runs(1):
        params = HousePricesParams(pace_ms=0)
        request = StartRunRequest(HousePricesRun(pipeline="house-prices", params=params))
        await app.state.runs.start(request)
    yield
    await app.state.assistant.shutdown()
    await app.state.runs.shutdown()
    await app.state.engine.dispose()


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    app = FastAPI(
        lifespan=lifespan,
        title="Glassbox API",
        version=__version__,
        summary="Machine learning you can watch: every step recorded as a live trace.",
    )
    app.state.settings = settings
    app.state.engine = create_engine(settings.database_url)
    store = SqlTraceStore(app.state.engine, settings.max_stored_runs)
    app.state.tracer = Tracer(store, EventBus())
    app.state.runs = RunsService(app.state.tracer, settings.max_active_runs)
    per_hour = settings.live_runs_per_hour
    app.state.live_runs = RateLimiter(per_hour, window_s=3600) if per_hour > 0 else None
    app.state.assistant = AssistantService(
        app.state.tracer, settings, UsageLedger(app.state.engine), make_llm(settings)
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=settings.cors_origin_regex,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", REQUEST_ID_HEADER],
        expose_headers=[REQUEST_ID_HEADER],
    )
    app.add_middleware(GZipMiddleware, minimum_size=1024)  # station payloads; skips SSE
    app.add_middleware(RequestIdMiddleware)
    install_error_handlers(app)
    app.include_router(health.router, prefix=API_PREFIX)
    app.include_router(runs.router, prefix=API_PREFIX)
    app.include_router(journeys.router, prefix=API_PREFIX)
    app.include_router(predict.router, prefix=API_PREFIX)
    app.include_router(chat.router, prefix=API_PREFIX)
    return app


app = create_app()
