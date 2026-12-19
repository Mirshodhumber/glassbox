"""The assistant's tools. All read-only: they look things up, they never change anything."""

import asyncio
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any, Literal

import numpy as np
from pydantic import BaseModel, ConfigDict, Field, JsonValue

from glassbox_api.assistant.retrieval import search
from glassbox_api.journeys.house_prices.dataset import FEATURES
from glassbox_api.journeys.house_prices.reference import reference
from glassbox_api.journeys.house_prices.stations import station_data
from glassbox_api.tracing.models import RunKind, SpanType, Status
from glassbox_api.tracing.recorder import RunHandle
from glassbox_api.tracing.sql_store import TraceStore

StationSlug = Literal["data", "clean", "features", "train", "evaluate", "predict"]


class ToolError(Exception):
    """A tool could not do what was asked; the message goes back to the model."""


@dataclass(frozen=True)
class ToolContext:
    run: RunHandle | None
    store: TraceStore | None


class _Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SearchDocsInput(_Input):
    query: str = Field(min_length=1, max_length=200, description="What to look for, in words.")


class StationInput(_Input):
    station: StationSlug


class RunMetricsInput(_Input):
    run_id: str | None = Field(
        default=None, max_length=32, description="Omit for the most recent finished training run."
    )


class ExplainInput(_Input):
    """One neighbourhood. Any feature left out is set to its median in the training data."""

    median_income: float | None = Field(
        default=None,
        ge=0.4,
        le=15.1,
        description="Median household income, tens of thousands of 1990 $.",
    )
    house_age: float | None = Field(
        default=None, ge=1, le=52, description="Median home age, years."
    )
    rooms_per_household: float | None = Field(default=None, ge=0.8, le=20)
    bedrooms_per_room: float | None = Field(default=None, ge=0.1, le=1)
    people_per_household: float | None = Field(default=None, ge=0.7, le=10)
    latitude: float | None = Field(default=None, ge=32.5, le=42)
    longitude: float | None = Field(default=None, ge=-124.4, le=-114.3)


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    input_model: type[BaseModel]
    run: Callable[[Any, ToolContext | None], Awaitable[JsonValue]]

    def spec(self) -> dict[str, Any]:
        """The tool as the Messages API takes it.

        Inputs stream as they are generated, so the agent validates them before running the tool.
        """
        return {
            "name": self.name,
            "description": self.description,
            "input_schema": self.input_model.model_json_schema(),
            "eager_input_streaming": True,
        }


async def _search_docs(args: SearchDocsInput, _ctx: ToolContext | None) -> JsonValue:
    hits = search(args.query, k=3)
    return [{"source": h.chunk.title, "score": h.score, "text": h.chunk.text} for h in hits]


_DROP = {
    "points", "rows", "sample_rows", "history", "predicted_vs_actual", "scatter", "residuals",
    "price_before", "price_after", "histogram",
}  # fmt: skip


def _compact(value: Any) -> Any:
    if isinstance(value, dict):
        out: dict[str, Any] = {}
        for key, item in value.items():
            if key in _DROP:
                continue
            if key == "loss_curve" and isinstance(item, list) and item:
                out[key] = {"epochs": len(item), "first": item[0], "last": item[-1]}
            else:
                out[key] = _compact(item)
        return out
    if isinstance(value, list):
        return [_compact(v) for v in value]
    if isinstance(value, float):
        return float(f"{value:.4g}") if abs(value) < 1000 else round(value, 2)
    return value


def station_facts(station: str) -> dict[str, Any]:
    """The key numbers of one station, without the hundreds of points its charts draw."""
    data = station_data(station)
    if data is None:
        raise ToolError(f"No station called {station!r}.")
    facts: dict[str, Any] = _compact(data.model_dump())
    return facts


async def _get_station_data(args: StationInput, _ctx: ToolContext | None) -> JsonValue:
    facts: JsonValue = await asyncio.to_thread(station_facts, args.station)
    return facts


async def _get_run_metrics(args: RunMetricsInput, ctx: ToolContext | None) -> JsonValue:
    if ctx is None or ctx.store is None:
        raise ToolError("Run history is not available here.")
    if args.run_id is not None:
        run = await ctx.store.get_run(args.run_id)
        if run is None:
            raise ToolError(f"No run with id {args.run_id!r}.")
    else:
        recent = await ctx.store.list_runs(50)
        run = next((r for r in recent if r.kind == RunKind.TRAIN and r.status == Status.OK), None)
        if run is None:
            raise ToolError("No training run has finished yet.")
    return {
        "run_id": run.id,
        "name": run.name,
        "status": run.status.value,
        "params": run.params,
        "result": run.result,
        "started_at": run.started_at.isoformat(),
        "duration_ms": run.duration_ms,
    }


def _medians() -> dict[str, float]:
    table = reference().table
    return {f: float(np.median(table[f])) for f in FEATURES}


async def _explain_prediction(args: ExplainInput, ctx: ToolContext | None) -> JsonValue:
    ref = await asyncio.to_thread(reference)
    medians = await asyncio.to_thread(_medians)
    given = args.model_dump(exclude_none=True)
    inputs = {f: float(given.get(f, medians[f])) for f in FEATURES}

    def explain() -> dict[str, JsonValue]:
        e = ref.trained.model.explain(inputs)
        parts = sorted(e.contributions.items(), key=lambda kv: abs(kv[1]), reverse=True)
        return {
            "price": round(e.price, 2),
            "baseline": round(e.baseline, 2),
            "contributions": {k: round(v, 2) for k, v in parts},
        }

    if ctx is not None and ctx.run is not None:
        async with ctx.run.span("model.predict", SpanType.PREDICT, input=inputs) as step:
            result = explain()
            step.set_attribute("price", result["price"])
            step.set_output(result)
    else:
        result = explain()
    return {
        **result,
        "inputs": {k: round(v, 4) for k, v in inputs.items()},
        "filled_in": [f for f in FEATURES if f not in given],
        "currency": "1990 US dollars",
    }


TOOLS: dict[str, Tool] = {
    t.name: t
    for t in (
        Tool(
            "search_docs",
            "Search Glassbox's own explanations of its three journeys: house prices, handwritten "
            "digits and the tiny language model (every station, its math and code). Use it when "
            "the passages given with the question don't cover it.",
            SearchDocsInput,
            _search_docs,
        ),
        Tool(
            "get_station_data",
            "The key numbers behind one station of the house-prices journey: data (columns and "
            "ranges), clean (rules and rows removed), features, train (settings, loss, weights), "
            "evaluate (scores against a baseline) or predict (examples).",
            StationInput,
            _get_station_data,
        ),
        Tool(
            "get_run_metrics",
            "Settings and results of a recorded training run: the most recent finished one, or "
            "the run with the given id.",
            RunMetricsInput,
            _get_run_metrics,
        ),
        Tool(
            "explain_prediction",
            "Predict a neighbourhood's median house value with the trained model and break it into "
            "how much each feature added or took away from the average. Features you leave out are "
            "set to their median. Prices are 1990 US dollars.",
            ExplainInput,
            _explain_prediction,
        ),
    )
}
