"""Trace storage in SQL (SQLite or Postgres), behind the small ``TraceStore`` interface."""

from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any, Protocol

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine

from glassbox_api.db import metrics, runs, spans
from glassbox_api.tracing.models import Metric, Run, RunKind, Span, Status

INTERRUPTED = "Interrupted: the server restarted before this run finished."


class TraceStore(Protocol):
    async def save_run(self, run: Run) -> None: ...
    async def get_run(self, run_id: str) -> Run | None: ...
    async def list_runs(
        self, limit: int, before: str | None = None, kind: RunKind | None = None
    ) -> list[Run]: ...
    async def fail_interrupted(self) -> int: ...
    async def save_span(self, span: Span) -> None: ...
    async def get_spans(self, run_id: str) -> list[Span]: ...
    async def save_metrics(self, run_id: str, values: Sequence[Metric]) -> None: ...
    async def get_metrics(self, run_id: str, name: str | None = None) -> list[Metric]: ...
    async def ping(self) -> bool: ...


def _ms(start: datetime, end: datetime) -> float:
    return (end - start).total_seconds() * 1000


def _utc(value: datetime | None) -> datetime | None:
    """SQLite hands datetimes back without a timezone; everything stored is UTC."""
    if value is None:
        return None
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def _row_dict(row: sa.Row[Any]) -> dict[str, Any]:
    data = dict(row._mapping)
    data.pop("seq", None)
    for key in ("started_at", "ended_at"):
        data[key] = _utc(data[key])
    return data


class SqlTraceStore:
    """Keeps the most recent ``max_runs`` runs; older finished runs go first, with their spans."""

    def __init__(self, engine: AsyncEngine, max_runs: int) -> None:
        self._engine = engine
        self._max_runs = max_runs
        dialect = postgresql if engine.dialect.name == "postgresql" else sqlite
        self._insert = dialect.insert

    def _upsert(self, table: sa.Table, values: dict[str, Any]) -> sa.Executable:
        statement = self._insert(table).values(**values)
        updates = {k: statement.excluded[k] for k in values if k != "id"}
        upsert: sa.Executable = statement.on_conflict_do_update(index_elements=["id"], set_=updates)
        return upsert

    async def save_run(self, run: Run) -> None:
        async with self._engine.begin() as conn:
            await conn.execute(self._upsert(runs, run.model_dump()))
            await self._evict(conn)

    async def _evict(self, conn: AsyncConnection) -> None:
        count = (await conn.execute(sa.select(sa.func.count()).select_from(runs))).scalar_one()
        excess = count - self._max_runs
        if excess <= 0:
            return
        still_running = sa.case((runs.c.status == Status.RUNNING.value, 1), else_=0)
        victims = (
            (
                await conn.execute(
                    sa.select(runs.c.id).order_by(still_running, runs.c.seq).limit(excess)
                )
            )
            .scalars()
            .all()
        )
        for table in (metrics, spans):
            await conn.execute(sa.delete(table).where(table.c.run_id.in_(victims)))
        await conn.execute(sa.delete(runs).where(runs.c.id.in_(victims)))

    async def get_run(self, run_id: str) -> Run | None:
        async with self._engine.connect() as conn:
            row = (await conn.execute(sa.select(runs).where(runs.c.id == run_id))).first()
        return None if row is None else Run.model_validate(_row_dict(row))

    async def list_runs(
        self, limit: int, before: str | None = None, kind: RunKind | None = None
    ) -> list[Run]:
        """Newest first; with ``before``, only runs created before that run."""
        query = sa.select(runs).order_by(runs.c.seq.desc()).limit(limit)
        if before is not None:
            cursor = sa.select(runs.c.seq).where(runs.c.id == before).scalar_subquery()
            query = query.where(runs.c.seq < cursor)
        if kind is not None:
            query = query.where(runs.c.kind == kind)
        async with self._engine.connect() as conn:
            rows = (await conn.execute(query)).all()
        return [Run.model_validate(_row_dict(r)) for r in rows]

    async def save_span(self, span: Span) -> None:
        """Insert or update a span. A span whose run no longer exists is dropped."""
        try:
            async with self._engine.begin() as conn:
                exists = await conn.execute(sa.select(runs.c.id).where(runs.c.id == span.run_id))
                if exists.first() is not None:
                    await conn.execute(self._upsert(spans, span.model_dump()))
        except IntegrityError:
            pass  # the run was evicted between the check and the write

    async def get_spans(self, run_id: str) -> list[Span]:
        query = sa.select(spans).where(spans.c.run_id == run_id).order_by(spans.c.seq)
        async with self._engine.connect() as conn:
            rows = (await conn.execute(query)).all()
        return [Span.model_validate(_row_dict(r)) for r in rows]

    async def save_metrics(self, run_id: str, values: Sequence[Metric]) -> None:
        if not values:
            return
        async with self._engine.begin() as conn:
            await conn.execute(
                sa.insert(metrics), [{"run_id": run_id, **m.model_dump()} for m in values]
            )

    async def get_metrics(self, run_id: str, name: str | None = None) -> list[Metric]:
        query = sa.select(metrics.c.name, metrics.c.step, metrics.c.value).where(
            metrics.c.run_id == run_id
        )
        if name is not None:
            query = query.where(metrics.c.name == name)
        async with self._engine.connect() as conn:
            rows = (await conn.execute(query.order_by(metrics.c.name, metrics.c.step))).all()
        return [Metric.model_validate(dict(r._mapping)) for r in rows]

    async def fail_interrupted(self) -> int:
        """Close runs a restart cut short, so they don't show as running forever.

        Each one ends at its last recorded moment: it stopped somewhere after that.
        """
        async with self._engine.connect() as conn:
            stuck = await conn.execute(
                sa.select(runs.c.id).where(runs.c.status == Status.RUNNING.value)
            )
            run_ids = stuck.scalars().all()
        for run_id in run_ids:
            run = await self.get_run(run_id)
            if run is None:
                continue
            run_spans = await self.get_spans(run_id)
            last = max([run.started_at, *(s.ended_at or s.started_at for s in run_spans)])
            for span in run_spans:
                if span.status == Status.RUNNING:
                    await self.save_span(
                        span.model_copy(
                            update={
                                "status": Status.ERROR,
                                "ended_at": last,
                                "duration_ms": _ms(span.started_at, last),
                                "error": INTERRUPTED,
                            }
                        )
                    )
            await self.save_run(
                run.model_copy(
                    update={
                        "status": Status.ERROR,
                        "ended_at": last,
                        "duration_ms": _ms(run.started_at, last),
                        "error": INTERRUPTED,
                    }
                )
            )
        return len(run_ids)

    async def ping(self) -> bool:
        async with self._engine.connect() as conn:
            await conn.execute(sa.select(1))
        return True
