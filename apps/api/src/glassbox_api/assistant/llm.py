"""One model call, streamed. The agent loop talks to the ``LLM`` protocol; tests script it."""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Literal, Protocol

from glassbox_api.assistant.pricing import Usage

if TYPE_CHECKING:
    from anthropic import AsyncAnthropic

Effort = Literal["low", "medium", "high"]


@dataclass(frozen=True)
class ToolCall:
    id: str
    name: str
    input: object


@dataclass(frozen=True)
class ModelReply:
    content: list[Any]  # the assistant turn, passed back to the API unchanged
    text: str
    tool_calls: list[ToolCall]
    stop_reason: str | None
    model: str
    usage: Usage


class LLM(Protocol):
    model: str

    async def reply(
        self,
        *,
        system: str,
        tools: list[dict[str, Any]],
        messages: list[dict[str, Any]],
        on_text: Callable[[str], Awaitable[None]],
    ) -> ModelReply: ...


class AnthropicLLM:
    """Claude on the Messages API (beta surface, for server-side refusal fallback).

    Adaptive thinking at the configured effort (``low`` suits chat); the stable system prompt and
    tool list are cached; a policy decline is retried on a fallback model chosen by the API.
    """

    JSON_RETRIES = 2

    def __init__(
        self,
        model: str,
        effort: Effort,
        max_tokens: int,
        client: "AsyncAnthropic | None" = None,
    ) -> None:
        # Imported here: loading it is most of the API's start, and a server without a key never
        # needs it.
        from anthropic import AsyncAnthropic

        self.model = model
        self._effort: Effort = effort
        self._max_tokens = max_tokens
        self._client = client or AsyncAnthropic(timeout=60.0, max_retries=2)

    async def reply(
        self,
        *,
        system: str,
        tools: list[dict[str, Any]],
        messages: list[dict[str, Any]],
        on_text: Callable[[str], Awaitable[None]],
    ) -> ModelReply:
        attempt = 0
        while True:
            try:
                async with self._client.beta.messages.stream(
                    model=self.model,
                    max_tokens=self._max_tokens,
                    system=[{"type": "text", "text": system}],
                    tools=tools,  # type: ignore[arg-type]  # dicts in the documented tool shape
                    messages=messages,  # type: ignore[arg-type]
                    output_config={"effort": self._effort},
                    cache_control={"type": "ephemeral"},
                    betas=["server-side-fallback-2026-07-01"],
                    fallbacks="default",
                ) as stream:
                    async for event in stream:
                        if event.type == "text":
                            await on_text(event.text)
                    message = await stream.get_final_message()
                break
            except ValueError:
                # Tool-input JSON the SDK could not parse at all: no tool_use id to answer, so the
                # turn is asked again (a few times). API errors are not ValueError and propagate.
                attempt += 1
                if attempt > self.JSON_RETRIES:
                    raise
        usage = message.usage
        text = "".join(b.text for b in message.content if b.type == "text")
        calls = [
            ToolCall(id=b.id, name=b.name, input=b.input)
            for b in message.content
            if b.type == "tool_use"
        ]
        return ModelReply(
            content=list(message.content),
            text=text,
            tool_calls=calls,
            stop_reason=message.stop_reason,
            model=message.model,
            usage=Usage(
                input_tokens=usage.input_tokens,
                output_tokens=usage.output_tokens,
                cache_read_tokens=usage.cache_read_input_tokens or 0,
                cache_write_tokens=usage.cache_creation_input_tokens or 0,
            ),
        )
