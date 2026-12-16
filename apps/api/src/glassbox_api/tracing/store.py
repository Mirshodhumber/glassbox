import asyncio
from collections import OrderedDict

from glassbox_api.tracing.models import Run, Span, Status


class InMemoryTraceStore:
    """Keeps the most recent runs and their spans in memory.

    Bounded so a public demo can't grow it forever: past ``max_runs`` the oldest finished run
    (and its spans) is dropped. Phase 2 adds a Postgres store with the same methods.
    """

    def __init__(self, max_runs: int) -> None:
        self._max_runs = max_runs
        self._runs: OrderedDict[str, Run] = OrderedDict()
        self._spans: dict[str, dict[str, Span]] = {}
        self._lock = asyncio.Lock()

    async def save_run(self, run: Run) -> None:
        async with self._lock:
            if run.id not in self._runs:
                self._spans[run.id] = {}
            self._runs[run.id] = run
            while len(self._runs) > self._max_runs:
                self._evict_one()

    def _evict_one(self) -> None:
        victim = next(
            (rid for rid, r in self._runs.items() if r.status != Status.RUNNING),
            next(iter(self._runs)),
        )
        del self._runs[victim]
        self._spans.pop(victim, None)

    async def get_run(self, run_id: str) -> Run | None:
        return self._runs.get(run_id)

    async def list_runs(self, limit: int) -> list[Run]:
        return list(reversed(self._runs.values()))[:limit]

    async def save_span(self, span: Span) -> None:
        async with self._lock:
            spans = self._spans.get(span.run_id)
            if spans is not None:
                spans[span.id] = span

    async def get_spans(self, run_id: str) -> list[Span]:
        return list(self._spans.get(run_id, {}).values())
