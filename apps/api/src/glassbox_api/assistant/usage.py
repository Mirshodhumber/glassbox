"""Guards on what the assistant may spend: a daily dollar ledger in SQL and a per-visitor limit."""

import math
from collections import deque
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


class RateLimiter:
    """At most ``limit`` events per ``window_s`` seconds for each key (a visitor's address).

    In memory: one API instance. Several instances would share it through Redis.
    """

    def __init__(self, limit: int, window_s: float, max_keys: int = 10_000) -> None:
        self._limit = limit
        self._window = window_s
        self._max_keys = max_keys
        self._events: dict[str, deque[float]] = {}

    def _recent(self, key: str, now: float) -> deque[float]:
        events = self._events.setdefault(key, deque())
        while events and events[0] <= now - self._window:
            events.popleft()
        return events

    def allow(self, key: str, now: float) -> bool:
        if len(self._events) > self._max_keys:
            self._events = {
                k: v for k, v in self._events.items() if v and v[-1] > now - self._window
            }
        events = self._recent(key, now)
        if len(events) >= self._limit:
            return False
        events.append(now)
        return True

    def retry_after(self, key: str, now: float) -> int:
        """Seconds until ``key`` may ask again (0 if it may now)."""
        events = self._recent(key, now)
        if len(events) < self._limit:
            return 0
        return max(1, math.ceil(events[0] + self._window - now))
