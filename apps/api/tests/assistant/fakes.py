"""A scripted stand-in for Claude: each reply is decided in advance, text arrives in pieces."""

from collections.abc import Awaitable, Callable
from typing import Any

from glassbox_api.assistant.llm import ModelReply, ToolCall
from glassbox_api.assistant.pricing import Usage


def text_reply(text: str, stop_reason: str = "end_turn", **usage: int) -> ModelReply:
    return ModelReply(
        content=[{"type": "text", "text": text}],
        text=text,
        tool_calls=[],
        stop_reason=stop_reason,
        model="claude-sonnet-5-5",
        usage=Usage(**({"input_tokens": 1000, "output_tokens": 100} | usage)),
    )


def tool_reply(*calls: tuple[str, object], text: str = "") -> ModelReply:
    tool_calls = [
        ToolCall(id=f"toolu_{i}", name=name, input=args) for i, (name, args) in enumerate(calls)
    ]
    content: list[Any] = [{"type": "text", "text": text}] if text else []
    content += [
        {"type": "tool_use", "id": c.id, "name": c.name, "input": c.input} for c in tool_calls
    ]
    return ModelReply(
        content=content,
        text=text,
        tool_calls=tool_calls,
        stop_reason="tool_use",
        model="claude-sonnet-5-5",
        usage=Usage(input_tokens=1200, output_tokens=60),
    )


class ScriptedLLM:
    model = "claude-sonnet-5-5"

    def __init__(self, *replies: ModelReply) -> None:
        self._replies = list(replies)
        self.requests: list[dict[str, Any]] = []

    async def reply(
        self,
        *,
        system: str,
        tools: list[dict[str, Any]],
        messages: list[dict[str, Any]],
        on_text: Callable[[str], Awaitable[None]],
    ) -> ModelReply:
        self.requests.append({"system": system, "tools": tools, "messages": list(messages)})
        if not self._replies:
            raise AssertionError("the agent asked for more replies than the script has")
        reply = self._replies.pop(0)
        for i in range(0, len(reply.text), 7):
            await on_text(reply.text[i : i + 7])
        return reply
