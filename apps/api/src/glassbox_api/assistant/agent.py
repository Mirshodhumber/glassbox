"""The assistant's loop: look up the docs, ask the model, run the tools it asks for, repeat.

Every step is a span on the run, so the visitor watches it happen in the flow viewer.
"""

import json
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from typing import Any

from pydantic import JsonValue, ValidationError

from glassbox_api.assistant.llm import LLM, ModelReply, ToolCall
from glassbox_api.assistant.pricing import Usage, cost_usd
from glassbox_api.assistant.retrieval import Hit, search
from glassbox_api.assistant.tools import Tool, ToolContext, ToolError
from glassbox_api.tracing.models import SpanType
from glassbox_api.tracing.recorder import RunHandle
from glassbox_api.tracing.sql_store import TraceStore

MAX_MODEL_CALLS = 5
REFUSAL = (
    "Sorry, I can't help with that one. Ask me about Glassbox's journeys, how the models "
    "work, or machine learning in general."
)
STEP_LIMIT = "I hit my step limit before finishing. Try a narrower question."
CUT_SHORT = "(My answer was cut short.)"

SYSTEM = """\
You are the guide inside Glassbox, a site that shows machine learning step by step. Journey 1 \
trains a linear regression model on the 1990 California census to predict a neighbourhood's median \
house value, in six stations: data, clean, features, train, evaluate and predict. Journey 2 \
trains a small convolutional network to read handwritten MNIST digits, in six stations: data, \
prepare, network, train, evaluate and predict. Journey 3 opens up a tiny transformer language \
model trained on children's stories, in four stations: stories, tokens, learning and engine, \
where every calculation behind each new token is on screen. Visitors ask you about those \
journeys, about how the models work, and about machine learning in general.

How to answer:
- Ground answers in Glassbox itself. Use the passages that come with each question, and your tools \
for exact numbers: look figures up rather than estimating them.
- For what a neighbourhood would cost, or why a price is what it is, use explain_prediction. \
Prices are in 1990 US dollars; say so when you quote one.
- Keep answers short: at most three short paragraphs, plain language, no headings. Define a \
technical term the first time you use it.
- If a question is outside what Glassbox covers, say so in a sentence; answer from general \
knowledge only if it is about machine learning.
- Every step you take is shown to the visitor as a live trace, so call a tool when it helps \
instead of describing what you would do.
"""

OnText = Callable[[str], Awaitable[None]]
OnUsage = Callable[[Usage, float], None]


@dataclass(frozen=True)
class Answer:
    text: str
    model: str
    stop_reason: str | None
    model_calls: int
    tool_calls: list[str]
    sources: list[str]
    usage: Usage
    cost_usd: float

    def result(self) -> dict[str, JsonValue]:
        """The run's result, as stored and shown in the flow viewer."""
        return {
            "answer": self.text,
            "model": self.model,
            "stop_reason": self.stop_reason,
            "model_calls": self.model_calls,
            "tool_calls": list(self.tool_calls),
            "sources": list(self.sources),
            "input_tokens": self.usage.input_tokens,
            "output_tokens": self.usage.output_tokens,
            "cache_read_tokens": self.usage.cache_read_tokens,
            "cache_write_tokens": self.usage.cache_write_tokens,
            "cost_usd": self.cost_usd,
        }


def _passages(hits: list[Hit]) -> str:
    if not hits:
        return "<passages />"
    body = "\n".join(
        f'<passage source="{h.chunk.title}">\n{h.chunk.text}\n</passage>' for h in hits
    )
    return f"<passages>\n{body}\n</passages>"


def _resolve(name: str, tools: Mapping[str, Tool]) -> Tool | None:
    """The tool by name, forgiving a difference in letter case when the match is unambiguous."""
    if name in tools:
        return tools[name]
    matches = [t for key, t in tools.items() if key.lower() == name.lower()]
    return matches[0] if len(matches) == 1 else None


async def _run_tool(
    call: ToolCall, run: RunHandle, tools: Mapping[str, Tool], ctx: ToolContext
) -> dict[str, Any]:
    tool = _resolve(call.name, tools)
    span_name = f"tool: {tool.name if tool else call.name}"
    try:
        async with run.span(span_name, SpanType.TOOL, input=call.input) as step:
            if tool is None:
                raise ToolError(f"Unknown tool {call.name!r}. Available tools: {', '.join(tools)}.")
            try:
                args = tool.input_model.model_validate(call.input)
            except ValidationError as exc:
                problems = "; ".join(
                    f"{'.'.join(map(str, e['loc'])) or 'input'}: {e['msg']}" for e in exc.errors()
                )
                raise ToolError(f"Invalid input for {tool.name}: {problems}") from None
            result = await tool.run(args, ctx)
            step.set_output(result)
    except ToolError as exc:
        return {
            "type": "tool_result",
            "tool_use_id": call.id,
            "is_error": True,
            "content": str(exc),
        }
    return {"type": "tool_result", "tool_use_id": call.id, "content": json.dumps(result)}


async def answer(
    question: str,
    history: list[dict[str, str]],
    run: RunHandle,
    llm: LLM,
    tools: Mapping[str, Tool],
    store: TraceStore | None,
    on_text: OnText,
    on_usage: OnUsage | None = None,
) -> Answer:
    """Answer one question, streaming its text through ``on_text``.

    ``on_usage`` hears each model call's tokens and cost as soon as it is paid for, so the spend is
    known even if a later step fails.
    """
    async with run.span("retrieve_docs", SpanType.RETRIEVAL, input=question) as step:
        hits = search(question, k=3)
        step.set_attribute("chunks", len(hits))
        if hits:
            step.set_attribute("top_score", hits[0].score)
        step.set_output([{"source": h.chunk.title, "score": h.score} for h in hits])

    messages: list[dict[str, Any]] = [*history]
    messages.append({"role": "user", "content": f"{_passages(hits)}\n\nQuestion: {question}"})
    specs = [t.spec() for t in tools.values()]
    ctx = ToolContext(run=run, store=store)

    parts: list[str] = []
    fresh_call = True

    async def emit(text: str) -> None:
        nonlocal fresh_call
        if not text:
            return
        if fresh_call and parts:
            parts.append("\n\n")
            await on_text("\n\n")
        fresh_call = False
        parts.append(text)
        await on_text(text)

    usage, cost, calls_made = Usage(), 0.0, 0
    used_tools: list[str] = []
    reply: ModelReply | None = None
    stop_reason: str | None = None
    for number in range(1, MAX_MODEL_CALLS + 1):
        fresh_call = True
        last = messages[-1]["content"]
        call_input = question if number == 1 else [r.get("tool_use_id") for r in last]
        async with run.span(f"llm_call {number}", SpanType.LLM, input=call_input) as step:
            reply = await llm.reply(system=SYSTEM, tools=specs, messages=messages, on_text=emit)
            call_cost = cost_usd(reply.model, reply.usage)
            for key, value in {
                "model": reply.model,
                "stop_reason": reply.stop_reason,
                "input_tokens": reply.usage.input_tokens,
                "output_tokens": reply.usage.output_tokens,
                "cache_read_tokens": reply.usage.cache_read_tokens,
                "cost_usd": call_cost,
            }.items():
                step.set_attribute(key, value)
            requested = [c.name for c in reply.tool_calls]
            step.set_output(reply.text or (f"calls {', '.join(requested)}" if requested else ""))
        calls_made += 1
        usage, cost = usage + reply.usage, cost + call_cost
        if on_usage is not None:
            on_usage(reply.usage, call_cost)
        stop_reason = reply.stop_reason
        messages.append({"role": "assistant", "content": reply.content})

        if reply.stop_reason == "refusal":
            fresh_call = True
            await emit(REFUSAL)
            break
        if reply.stop_reason == "max_tokens":
            fresh_call = True
            await emit(CUT_SHORT)
            break
        if not reply.tool_calls:
            break
        if number == MAX_MODEL_CALLS:
            stop_reason = "step_limit"
            fresh_call = True
            await emit(STEP_LIMIT)
            break
        results = []
        for call in reply.tool_calls:
            tool = _resolve(call.name, tools)
            used_tools.append(tool.name if tool else call.name)
            results.append(await _run_tool(call, run, tools, ctx))
        messages.append({"role": "user", "content": results})

    return Answer(
        text="".join(parts),
        model=reply.model if reply else llm.model,
        stop_reason=stop_reason,
        model_calls=calls_made,
        tool_calls=used_tools,
        sources=[h.chunk.title for h in hits],
        usage=usage,
        cost_usd=round(cost, 6),
    )
