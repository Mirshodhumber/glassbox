from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from glassbox_api import __version__

router = APIRouter(tags=["health"])


class Health(BaseModel):
    status: Literal["ok"]
    version: str


class Ready(BaseModel):
    status: Literal["ready"]
    checks: dict[str, str]


@router.get("/health", summary="Liveness check")
async def health() -> Health:
    return Health(status="ok", version=__version__)


@router.get(
    "/ready",
    summary="Readiness check",
    responses={503: {"description": "The database is unavailable (problem details)"}},
)
async def ready(request: Request) -> Ready:
    try:
        await request.app.state.tracer.store.ping()
    except Exception:
        raise HTTPException(status_code=503, detail="The database is unavailable.") from None
    return Ready(status="ready", checks={"database": "ok"})
