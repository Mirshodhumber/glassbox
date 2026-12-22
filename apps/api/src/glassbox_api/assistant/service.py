"""Admits a question (switched on? under budget? under the visitor's limit?) and runs its answer."""

import asyncio
import logging
import os
import time
import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from glassbox_api.assistant.agent import answer
from glassbox_api.assistant.llm import LLM, AnthropicLLM
from glassbox_api.assistant.pricing import Usage
from glassbox_api.assistant.showcase import ShowcaseItem, showcase_items
from glassbox_api.assistant.tools import TOOLS
from glassbox_api.assistant.usage import UsageLedger
from glassbox_api.config import Settings
from glassbox_api.tracing import RunKind, Tracer
from glassbox_api.tracing.models import ResponseModel, TraceEvent
from glassbox_api.visitors import RateLimiter

logger = logging.getLogger(__name__)

MAX_QUESTION_CHARS = 500
SUGGESTIONS = [
    "Why does income matter so much to the price?",
    "What would a home near San Francisco cost if the median income were $80,000?",
    "What happens if the learning rate is too big?",
    "Is an R² of 0.62 good?",
    "Which rows did cleaning remove, and why?",
]

Mode = Literal["live", "replay", "off"]


class ChatTurn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=MAX_QUESTION_CHARS)
    history: list[ChatTurn] = Field(
        default_factory=list,
        max_length=6,
        description="Earlier turns of this conversation, oldest first: user, assistant, user, …",
    )

    @field_validator("question")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Ask a question.")
        return value.strip()

    @model_validator(mode="after")
    def _alternating(self) -> "ChatRequest":
        expected = ["user", "assistant"] * (len(self.history) // 2 + 1)
        if [t.role for t in self.history] != expected[: len(self.history)] or len(self.history) % 2:
            raise ValueError("history must alternate user and assistant turns, starting with user")
        return self


class AssistantStatus(ResponseModel):
    mode: Mode = Field(
        description="live: answers are generated now. replay: today's budget is spent, recorded "
        "answers can be replayed. off: no API key on this server."
    )
    model: str | None
    questions_per_hour: int
    max_question_chars: int = MAX_QUESTION_CHARS
    suggestions: list[str]
    showcase: list[ShowcaseItem]


class AssistantUnavailableError(Exception):
    pass


class RateLimitedError(Exception):
    def __init__(self, retry_after: int) -> None:
        super().__init__(f"Retry after {retry_after} s")
        self.retry_after = retry_after


class BusyError(Exception):
    pass


def make_llm(settings: Settings) -> LLM | None:
    enabled = settings.assistant_enabled
    if enabled is None:
        enabled = bool(
            os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN")
        )
    if not enabled:
        return None
    try:
        return AnthropicLLM(
            settings.assistant_model, settings.assistant_effort, settings.assistant_max_tokens
        )
    except Exception:
        logger.exception("The assistant is switched on but the Anthropic client could not start")
        return None


class AssistantService:
    def __init__(
        self, tracer: Tracer, settings: Settings, ledger: UsageLedger, llm: LLM | None
    ) -> None:
        self.tracer = tracer
        self.ledger = ledger
        self.llm = llm
        self._settings = settings
        self._limiter = RateLimiter(settings.assistant_questions_per_hour, window_s=3600)
        self._tasks: dict[str, asyncio.Task[None]] = {}

    async def mode(self) -> Mode:
        if self.llm is None:
            return "off"
        if await self.ledger.spent() >= self._settings.assistant_daily_budget_usd:
            return "replay"
        return "live"

    async def status(self) -> AssistantStatus:
        mode = await self.mode()
        return AssistantStatus(
            mode=mode,
            model=self.llm.model if self.llm is not None else None,
            questions_per_hour=self._settings.assistant_questions_per_hour,
            suggestions=SUGGESTIONS,
            showcase=showcase_items(),
        )

    async def admit(self, visitor: str) -> None:
        """Raise if this visitor's question can't be answered now; otherwise count it."""
        mode = await self.mode()
        if mode == "off":
            raise AssistantUnavailableError(
                "The assistant isn't switched on for this server. You can replay recorded answers."
            )
        if mode == "replay":
            raise AssistantUnavailableError(
                "Today's budget for live answers is spent. You can replay recorded answers; "
                "live answers come back tomorrow (UTC)."
            )
        if len(self._tasks) >= self._settings.assistant_max_active:
            raise BusyError
        now = time.monotonic()
        if not self._limiter.allow(visitor, now):
            raise RateLimitedError(self._limiter.retry_after(visitor, now))

    def launch(self, request: ChatRequest, run_id: str | None = None) -> str:
        """Start answering in the background; the answer finishes even if nobody is listening."""
        run_id = run_id or uuid.uuid4().hex
        task = asyncio.create_task(self._execute(run_id, request))
        self._tasks[run_id] = task
        task.add_done_callback(lambda _: self._tasks.pop(run_id, None))
        return run_id

    async def _execute(self, run_id: str, request: ChatRequest) -> None:
        llm = self.llm
        if llm is None:
            return
        bus = self.tracer.bus

        async def on_text(text: str) -> None:
            bus.publish(TraceEvent(type="answer.delta", run_id=run_id, text=text))

        question = request.question
        history = [t.model_dump() for t in request.history]
        paid: list[tuple[Usage, float]] = []  # each model call's tokens and cost, as it is paid for
        try:
            async with self.tracer.run(
                RunKind.CHAT,
                f"Answer: {question[:80]}{'…' if len(question) > 80 else ''}",
                params={"question": question, "model": llm.model, "history_turns": len(history)},
                run_id=run_id,
            ) as run:
                outcome = await answer(
                    question,
                    history,
                    run,
                    llm,
                    TOOLS,
                    self.tracer.store,
                    on_text,
                    on_usage=lambda usage, cost: paid.append((usage, cost)),
                )
                run.set_result(outcome.result())
        except Exception:
            logger.exception("Answer %s failed", run_id)  # already recorded on the run as an error
        finally:
            # Whatever was paid for counts against the budget, whether or not the answer finished.
            try:
                await self.ledger.record(
                    sum(cost for _, cost in paid), sum((u for u, _ in paid), Usage())
                )
            except Exception:
                logger.exception("Could not record the spend of answer %s", run_id)

    def running(self, run_id: str) -> bool:
        return run_id in self._tasks

    async def wait_idle(self) -> None:
        await asyncio.gather(*self._tasks.values(), return_exceptions=True)

    async def shutdown(self) -> None:
        tasks = list(self._tasks.values())
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
