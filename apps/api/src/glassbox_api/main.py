from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from glassbox_api import __version__
from glassbox_api.config import Settings
from glassbox_api.errors import install_error_handlers
from glassbox_api.middleware import REQUEST_ID_HEADER, RequestIdMiddleware
from glassbox_api.routes import health

API_PREFIX = "/api/v1"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    app = FastAPI(
        title="Glassbox API",
        version=__version__,
        summary="Machine learning you can watch: every step recorded as a live trace.",
    )
    app.state.settings = settings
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
    return app


app = create_app()
