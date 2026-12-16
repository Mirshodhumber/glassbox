import re
from pathlib import Path

import httpx

from glassbox_api import __version__
from glassbox_api.config import Settings
from glassbox_api.main import create_app


async def test_health_ok(client: httpx.AsyncClient) -> None:
    r = await client.get("/api/v1/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "version": __version__}


async def test_ready_ok(client: httpx.AsyncClient) -> None:
    r = await client.get("/api/v1/ready")
    assert r.status_code == 200
    assert r.json()["status"] == "ready"


async def test_request_id_echoed(client: httpx.AsyncClient) -> None:
    r = await client.get("/api/v1/health", headers={"X-Request-ID": "abc123"})
    assert r.headers["x-request-id"] == "abc123"


async def test_request_id_generated(client: httpx.AsyncClient) -> None:
    r = await client.get("/api/v1/health")
    assert re.fullmatch(r"[0-9a-f]{32}", r.headers["x-request-id"])


async def test_unsafe_request_id_replaced(client: httpx.AsyncClient) -> None:
    r = await client.get("/api/v1/health", headers={"X-Request-ID": "bad id\twith spaces"})
    assert re.fullmatch(r"[0-9a-f]{32}", r.headers["x-request-id"])


async def test_ready_is_503_problem_when_the_database_is_down(tmp_path: Path) -> None:
    unreachable = f"sqlite+aiosqlite:///{(tmp_path / 'missing' / 'x.db').as_posix()}"
    app = create_app(Settings(database_url=unreachable))
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/v1/ready")
    await app.state.engine.dispose()
    assert r.status_code == 503
    assert r.headers["content-type"].startswith("application/problem+json")
