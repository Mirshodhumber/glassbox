"""What makes the API fit to run in public: a quick start, visitor limits, and private text."""

import os
import subprocess
import sys

import httpx
import pytest

from glassbox_api.config import Settings
from glassbox_api.db import create_engine, migrate
from glassbox_api.main import create_app

HOUSE_RUN = {"pipeline": "house-prices", "params": {"epochs": 1}}
WRITE = {"text": "My secret text", "max_new_tokens": 1, "temperature": 0}


def test_starting_without_a_key_does_not_load_the_anthropic_library() -> None:
    code = "import sys, glassbox_api.main; sys.exit('anthropic' in sys.modules)"
    no_key = {"ANTHROPIC_API_KEY": "", "ANTHROPIC_AUTH_TOKEN": ""}
    done = subprocess.run([sys.executable, "-c", code], env={**os.environ, **no_key})
    assert done.returncode == 0


async def _client(database_url: str, **settings: object) -> httpx.AsyncClient:
    app = create_app(Settings(database_url=database_url, **settings))  # type: ignore[arg-type]
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")


@pytest.fixture
async def migrated(database_url: str) -> str:
    engine = create_engine(database_url)
    await migrate(engine)
    await engine.dispose()
    return database_url


async def test_live_runs_are_limited_per_visitor(migrated: str) -> None:
    async with await _client(migrated, live_runs_per_hour=2, trusted_proxy_hops=1) as client:
        one = {"X-Forwarded-For": "203.0.113.1"}
        first = await client.post("/api/v1/runs", json=HOUSE_RUN, headers=one)
        second = await client.post("/api/v1/predict/next-tokens", json=WRITE, headers=one)
        third = await client.post("/api/v1/predict/next-tokens", json=WRITE, headers=one)
        fourth = await client.post("/api/v1/runs", json=HOUSE_RUN, headers=one)
        other = await client.post(
            "/api/v1/predict/next-tokens", json=WRITE, headers={"X-Forwarded-For": "203.0.113.2"}
        )
    assert [first.status_code, second.status_code] == [202, 200]
    assert [third.status_code, fourth.status_code] == [429, 429]
    assert int(third.headers["retry-after"]) > 3000
    assert "minutes" in third.json()["detail"]
    assert other.status_code == 200


async def test_visitors_are_told_apart_by_the_hosts_own_header(migrated: str) -> None:
    async with await _client(
        migrated, live_runs_per_hour=1, visitor_header="CF-Connecting-IP"
    ) as client:

        async def write(address: str, claimed: str) -> int:
            headers = {"CF-Connecting-IP": address, "X-Forwarded-For": claimed}
            url = "/api/v1/predict/next-tokens"
            return (await client.post(url, json=WRITE, headers=headers)).status_code

        assert await write("203.0.113.1", "198.51.100.1") == 200
        # Claiming to be someone else in X-Forwarded-For doesn't earn another run.
        assert await write("203.0.113.1", "198.51.100.2") == 429
        assert await write("203.0.113.2", "198.51.100.1") == 200


async def test_no_limit_by_default(client: httpx.AsyncClient) -> None:
    for _ in range(3):
        assert (await client.post("/api/v1/predict/next-tokens", json=WRITE)).status_code == 200


async def test_visitors_text_can_be_kept_off_the_runs_list(migrated: str) -> None:
    async with await _client(migrated, list_visitor_text=False) as client:
        written = (await client.post("/api/v1/predict/next-tokens", json=WRITE)).json()
        trained = (await client.post("/api/v1/runs", json=HOUSE_RUN)).json()
        listed = (await client.get("/api/v1/runs")).json()
        direct = await client.get(f"/api/v1/runs/{written['run_id']}")
    assert [r["id"] for r in listed] == [trained["run_id"]]
    assert direct.status_code == 200  # whoever has the link can still open it


async def test_cors_allows_the_sites_own_vercel_addresses_only(migrated: str) -> None:
    pattern = r"https://glassbox[a-z0-9-]*\.vercel\.app"
    async with await _client(migrated, cors_origin_regex=pattern) as client:
        ours = await client.get(
            "/api/v1/health", headers={"Origin": "https://glassbox-ml.vercel.app"}
        )
        theirs = await client.get(
            "/api/v1/health", headers={"Origin": "https://glassbox.vercel.app.evil.com"}
        )
    assert ours.headers["access-control-allow-origin"] == "https://glassbox-ml.vercel.app"
    assert "access-control-allow-origin" not in theirs.headers
