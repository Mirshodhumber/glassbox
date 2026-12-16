from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, Field, JsonValue


class SpanType(StrEnum):
    DATA = "data"
    TRAIN = "train"
    EVAL = "eval"
    PREDICT = "predict"
    RETRIEVAL = "retrieval"
    LLM = "llm"
    TOOL = "tool"


class RunKind(StrEnum):
    TRAIN = "train"
    PREDICT = "predict"
    CHAT = "chat"
    EXTERNAL = "external"


class Status(StrEnum):
    RUNNING = "running"
    OK = "ok"
    ERROR = "error"


class Span(BaseModel):
    """One step of a run. Spans nest through ``parent_id``."""

    id: str
    run_id: str
    parent_id: str | None = None
    name: str
    type: SpanType
    status: Status
    started_at: datetime
    ended_at: datetime | None = None
    duration_ms: float | None = None
    attributes: dict[str, JsonValue] = Field(default_factory=dict)
    input_preview: str | None = None
    output_preview: str | None = None
    error: str | None = None


class Run(BaseModel):
    """One execution of a pipeline, a prediction, a chat answer or an external job."""

    id: str
    kind: RunKind
    name: str
    status: Status
    params: dict[str, JsonValue] = Field(default_factory=dict)
    started_at: datetime
    ended_at: datetime | None = None
    duration_ms: float | None = None
    span_count: int = 0
    result: dict[str, JsonValue] | None = None
    error: str | None = None


class Trace(BaseModel):
    run: Run
    spans: list[Span]


EventType = Literal["run.started", "span.started", "span.ended", "run.ended"]


class TraceEvent(BaseModel):
    """What the live stream sends: a span or run snapshot at a moment in time."""

    type: EventType
    run_id: str
    span: Span | None = None
    run: Run | None = None
