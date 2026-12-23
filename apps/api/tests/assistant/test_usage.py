from datetime import date

import pytest
from sqlalchemy.ext.asyncio import AsyncEngine

from glassbox_api.assistant.pricing import Usage
from glassbox_api.assistant.usage import UsageLedger
from glassbox_api.visitors import RateLimiter


async def test_ledger_sums_todays_spend_only(engine: AsyncEngine) -> None:
    ledger = UsageLedger(engine)
    yesterday, today = date(2026, 12, 15), date(2026, 12, 16)
    await ledger.record(0.25, Usage(input_tokens=10), day=yesterday)
    await ledger.record(0.01, Usage(input_tokens=100, output_tokens=5), day=today)
    await ledger.record(0.02, Usage(input_tokens=200, output_tokens=7), day=today)

    assert await ledger.spent(today) == pytest.approx(0.03)
    assert await ledger.spent(yesterday) == pytest.approx(0.25)
    assert await ledger.spent(date(2026, 12, 17)) == 0
    assert await ledger.questions(today) == 2


async def test_ledger_survives_a_new_instance(engine: AsyncEngine) -> None:
    day = date(2026, 12, 16)
    await UsageLedger(engine).record(0.1, Usage(), day=day)
    assert await UsageLedger(engine).spent(day) == pytest.approx(0.1)


def test_limiter_allows_the_limit_per_window_then_refuses() -> None:
    limiter = RateLimiter(limit=3, window_s=3600)
    assert [limiter.allow("a", now=t) for t in (0, 1, 2, 3)] == [True, True, True, False]
    assert limiter.allow("b", now=3)  # visitors are counted separately
    assert limiter.allow("a", now=3601)  # the first question has left the window


def test_limiter_says_when_the_next_question_is_allowed() -> None:
    limiter = RateLimiter(limit=1, window_s=60)
    limiter.allow("a", now=100)
    assert limiter.retry_after("a", now=130) == 30
