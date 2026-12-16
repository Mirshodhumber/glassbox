"""Alembic environment.

Two ways in: the app passes an open connection (``config.attributes["connection"]``) when it
migrates on startup, and the ``alembic`` command line connects with ``GLASSBOX_DATABASE_URL``.
"""

import asyncio

from alembic import context
from sqlalchemy import Connection

from glassbox_api.config import Settings
from glassbox_api.db import create_engine, metadata

config = context.config


def _run(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=metadata,
        render_as_batch=connection.dialect.name == "sqlite",  # SQLite can't ALTER most things
    )
    with context.begin_transaction():
        context.run_migrations()


async def _run_from_url(url: str) -> None:
    engine = create_engine(url)
    async with engine.begin() as connection:
        await connection.run_sync(_run)
    await engine.dispose()


connection = config.attributes.get("connection")
if connection is not None:
    _run(connection)
elif context.is_offline_mode():
    raise SystemExit("Offline (SQL script) migrations are not supported; connect to a database.")
else:
    asyncio.run(_run_from_url(config.get_main_option("sqlalchemy.url") or Settings().database_url))
