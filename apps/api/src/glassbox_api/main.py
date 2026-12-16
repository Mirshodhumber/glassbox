from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from glassbox_api import __version__
from glassbox_api.config import Settings
from glassbox_api.errors import install_error_handlers
from glassbox_api.middleware import REQUEST_ID_HEADER, RequestIdMiddleware
from glassbox_api.routes import health, runs
from glassbox_api.runs_service import RunsService
from glassbox_api.tracing import EventBus, InMemoryTraceStore, Tracer

API_PREFIX = "/api/v1"


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    yield
    await app.state.runs.shutdown()


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    app = FastAPI(
        lifespan=lifespan,
        title="Glassbox API",
        version=__version__,
        summary="Machine learning you can watch: every step recorded as a live trace.",
    )
    app.state.settings = settings
    app.state.tracer = Tracer(InMemoryTraceStore(settings.max_stored_runs), EventBus())
    app.state.runs = RunsService(app.state.tracer, settings.max_active_runs)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", REQUEST_ID_HEADER],
        expose_headers=[REQUEST_ID_HEADER],
    )
    app.add_middleware(RequestIdMiddleware)
    install_error_handlers(app)
    app.include_router(health.router, prefix=API_PREFIX)
    app.include_router(runs.router, prefix=API_PREFIX)
    return app


app = create_app()
