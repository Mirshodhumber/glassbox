"""Who is calling, and how often: per-visitor limits for a public server."""

import math
import time
from collections import deque

from fastapi import HTTPException, Request

from glassbox_api.config import Settings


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


def visitor_key(request: Request) -> str:
    """Who is asking, for the per-visitor limit.

    The client address: from the header the host sets, if one is configured, else from
    X-Forwarded-For only as far as proxies are trusted.
    """
    settings: Settings = request.app.state.settings
    if settings.visitor_header and (address := request.headers.get(settings.visitor_header)):
        return address.strip()
    hops = settings.trusted_proxy_hops
    if hops > 0:
        forwarded = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",")]
        forwarded = [p for p in forwarded if p]
        if len(forwarded) >= hops:
            return forwarded[-hops]
    return request.client.host if request.client else "unknown"


def limit_live_runs(request: Request) -> None:
    """Count one live run (training, or the token engine writing) against this visitor's hour."""
    limiter: RateLimiter | None = request.app.state.live_runs
    if limiter is None:
        return
    visitor, now = visitor_key(request), time.monotonic()
    if limiter.allow(visitor, now):
        return
    wait = limiter.retry_after(visitor, now)
    minutes = math.ceil(wait / 60)
    raise HTTPException(
        status_code=429,
        detail="That's a lot of live runs in one hour. You can start another in "
        f"{minutes} minute{'' if minutes == 1 else 's'}; the lessons all still work.",
        headers={"Retry-After": str(wait)},
    )
