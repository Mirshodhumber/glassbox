from typing import Literal

from fastapi import APIRouter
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


@router.get("/ready", summary="Readiness check")
async def ready() -> Ready:
    return Ready(status="ready", checks={"trace_store": "ok"})
