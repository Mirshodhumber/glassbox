"""The guard on what the assistant may spend: a daily dollar ledger in SQL."""

from datetime import UTC, date, datetime

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.ext.asyncio import AsyncEngine

from glassbox_api.assistant.pricing import Usage
from glassbox_api.db import assistant_usage


def today() -> date:
    return datetime.now(UTC).date()


class UsageLedger:
    """Dollars and tokens spent per UTC day. In SQL, so the daily cap survives a restart."""

    def __init__(self, engine: AsyncEngine) -> None:
        self._engine = engine
        self._insert = postgresql.insert if engine.dialect.name == "postgresql" else sqlite.insert

    async def record(self, cost_usd: float, usage: Usage, day: date | None = None) -> None:
        values = {
            "day": day or today(),
            "questions": 1,
            "input_tokens": usage.input_tokens,
            "output_tokens": usage.output_tokens,
            "cache_read_tokens": usage.cache_read_tokens,
            "cache_write_tokens": usage.cache_write_tokens,
            "cost_usd": cost_usd,
        }
        statement = self._insert(assistant_usage).values(**values)
        statement = statement.on_conflict_do_update(
            index_elements=["day"],
            set_={k: assistant_usage.c[k] + statement.excluded[k] for k in values if k != "day"},
        )
        async with self._engine.begin() as connection:
            await connection.execute(statement)

    async def _value(self, column: str, day: date | None) -> float:
        query = sa.select(assistant_usage.c[column]).where(
            assistant_usage.c.day == (day or today())
        )
        async with self._engine.connect() as connection:
            value = (await connection.execute(query)).scalar()
        return float(value or 0)

    async def spent(self, day: date | None = None) -> float:
        return await self._value("cost_usd", day)

    async def questions(self, day: date | None = None) -> int:
        return int(await self._value("questions", day))
