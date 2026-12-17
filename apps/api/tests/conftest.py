"""Shared fixtures. Every test gets a freshly migrated database.

By default that is a throwaway SQLite file. Set ``GLASSBOX_TEST_DATABASE_URL`` (for example
``postgresql+asyncpg://glassbox:glassbox@localhost:5432/glassbox_test``) to run the same suite on
Postgres: the schema is dropped and rebuilt with the migrations before each test.
"""

import os
from collections.abc import AsyncIterator
from pathlib import Path

import httpx
import pytest
from fastapi import FastAPI
from sqlalchemy.ext.asyncio import AsyncEngine

from glassbox_api.config import Settings
from glassbox_api.db import create_engine, downgrade_all, migrate
from glassbox_api.main import create_app


@pytest.fixture
def database_url(tmp_path: Path) -> str:
    return os.environ.get("GLASSBOX_TEST_DATABASE_URL") or (
        f"sqlite+aiosqlite:///{(tmp_path / 'test.db').as_posix()}"
    )


@pytest.fixture
async def engine(database_url: str) -> AsyncIterator[AsyncEngine]:
    engine = create_engine(database_url)
    if engine.dialect.name != "sqlite":
        await downgrade_all(engine)
    await migrate(engine)
    yield engine
    await engine.dispose()


@pytest.fixture
def settings() -> Settings:
    return Settings()


@pytest.fixture
async def app(settings: Settings, database_url: str, engine: AsyncEngine) -> AsyncIterator[FastAPI]:
    # The ``engine`` fixture has already migrated the database this app connects to.
    app = create_app(settings.model_copy(update={"database_url": database_url}))
    yield app
    await app.state.assistant.shutdown()
    await app.state.runs.shutdown()
    await app.state.engine.dispose()


@pytest.fixture
async def client(app: FastAPI) -> AsyncIterator[httpx.AsyncClient]:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
