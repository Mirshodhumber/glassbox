"""Replay mode: answers recorded from the real assistant, played back at no cost.

``showcase.json`` holds full traces exported from real runs by ``scripts/record_showcase.py``. It
may be empty: then there is nothing to replay, and the Ask page says so.
"""

import json
from functools import cache
from pathlib import Path

from pydantic import BaseModel

from glassbox_api.tracing.models import ResponseModel, Trace

SHOWCASE_PATH = Path(__file__).with_name("showcase.json")


class ShowcaseItem(ResponseModel):
    slug: str
    question: str


class _Entry(BaseModel):
    slug: str
    question: str
    trace: Trace


@cache
def _entries() -> dict[str, _Entry]:
    if not SHOWCASE_PATH.exists():
        return {}
    raw = json.loads(SHOWCASE_PATH.read_text(encoding="utf-8"))
    return {e.slug: e for e in (_Entry.model_validate(item) for item in raw)}


def showcase_items() -> list[ShowcaseItem]:
    return [ShowcaseItem(slug=e.slug, question=e.question) for e in _entries().values()]


def showcase_trace(slug: str) -> Trace | None:
    entry = _entries().get(slug)
    return entry.trace if entry else None
