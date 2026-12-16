import asyncio
from collections import defaultdict
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from glassbox_api.tracing.models import TraceEvent


class EventBus:
    """In-process pub/sub for live trace events, keyed by run id.

    Phase 2 swaps this for Redis pub/sub so several API instances can share it.
    """

    def __init__(self) -> None:
        self._subscribers: defaultdict[str, set[asyncio.Queue[TraceEvent]]] = defaultdict(set)

    @asynccontextmanager
    async def subscribe(self, run_id: str) -> AsyncIterator[asyncio.Queue[TraceEvent]]:
        queue: asyncio.Queue[TraceEvent] = asyncio.Queue()
        self._subscribers[run_id].add(queue)
        try:
            yield queue
        finally:
            subscribers = self._subscribers.get(run_id)
            if subscribers is not None:
                subscribers.discard(queue)
                if not subscribers:
                    del self._subscribers[run_id]

    def publish(self, event: TraceEvent) -> None:
        for queue in self._subscribers.get(event.run_id, ()):
            queue.put_nowait(event)
