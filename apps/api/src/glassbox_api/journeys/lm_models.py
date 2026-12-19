"""What the language-model journey's stations and endpoints return."""

from typing import Literal

from pydantic import Field

from glassbox_api.tracing.models import ResponseModel


class TokenPiece(ResponseModel):
    id: int = Field(ge=0, description="The token's number in the vocabulary.")
    text: str = Field(description="Its text; a leading space is part of the token.")


class WordSplitOut(ResponseModel):
    text: str
    stages: list[list[TokenPiece]] = Field(
        description="The word as bytes, then after each merge that changed it; the last is final. "
        "A word longer than any in the stories lists only its bytes and its final tokens."
    )
    merges: int = Field(ge=0, description="How many merges changed the word.")


class TokenizeResult(ResponseModel):
    tokens: list[TokenPiece]
    words: list[WordSplitOut]
    characters: int
    bytes: int


class EnginePartOut(ResponseModel):
    key: str = Field(description="Which part, e.g. 'embed', 'l1.attention', 'pick'.")
    title: str
    vector: list[float] | None = Field(
        description="The token's 64 numbers after this part (none for scores and pick)."
    )
    token_row: list[float] | None = Field(None, description="Embed only: the token's row.")
    position_row: list[float] | None = Field(None, description="Embed only: the position's row.")
    heads: list[list[float]] | None = Field(
        None, description="Attention only: per head, how much it read each token so far."
    )
    neurons: list[float] | None = Field(
        None, description="Feed-forward only: the 256 hidden neurons after GELU."
    )
    multiply_adds: int
    ms: float = Field(description="Time this part took on the server, in milliseconds.")


class CandidateOut(ResponseModel):
    id: int
    text: str
    score: float = Field(description="The raw score (logit).")
    probability: float = Field(
        description="After temperature; at temperature 0, the model's own probability."
    )


class EngineStepOut(ResponseModel):
    position: int
    token_in: TokenPiece
    parts: list[EnginePartOut]
    top: list[CandidateOut] = Field(description="The 10 most likely next tokens.")
    picked: CandidateOut
    draw: float | None = Field(
        description="The random number that picked the token; none at temperature 0."
    )
    multiply_adds: int


class EngineRun(ResponseModel):
    model: Literal["tiny-transformer"] = "tiny-transformer"
    run_id: str | None = Field(description="The recorded run, to open in the run viewer.")
    prompt: list[TokenPiece]
    truncated: bool = Field(description="True when the start of a long text was left out.")
    steps: list[EngineStepOut]
    stopped: Literal["length", "end_of_story"]
    text: str = Field(description="What the model wrote.")
    prefill_multiply_adds: int = Field(description="Reading the prompt before the first token.")
    compute_ms: float
    temperature: float


class TokenCount(ResponseModel):
    token: TokenPiece
    count: int


class LmStoriesStation(ResponseModel):
    kind: Literal["lm_stories"] = "lm_stories"
    stories: int
    train_stories: int
    validation_stories: int
    characters: int
    tokens: int
    examples: list[str] = Field(description="Three whole stories from the training set.")
    common_tokens: list[TokenCount] = Field(description="The 30 most frequent tokens.")


class MergeOut(ResponseModel):
    rank: int
    left: TokenPiece
    right: TokenPiece
    merged: TokenPiece


class LmTokensStation(ResponseModel):
    kind: Literal["lm_tokens"] = "lm_tokens"
    vocab_size: int
    merges: int
    bytes_per_token: float = Field(description="Average bytes of story text per token.")
    first_merges: list[MergeOut]
    longest: list[TokenPiece] = Field(description="The longest tokens in the vocabulary.")
    example: TokenizeResult


class TrainingSettingsOut(ResponseModel):
    steps: int
    batch: int
    context: int
    peak_lr: float
    final_lr: float
    warmup: int


class CurvePointOut(ResponseModel):
    step: int
    train_loss: float


class SampleOut(ResponseModel):
    prompt: str
    text: str


class CheckpointOut(ResponseModel):
    step: int
    train_loss: float
    validation_loss: float
    samples: list[SampleOut]


class LmLearningStation(ResponseModel):
    kind: Literal["lm_learning"] = "lm_learning"
    weights: int
    settings: TrainingSettingsOut
    curve: list[CurvePointOut]
    checkpoints: list[CheckpointOut]
    seconds: float
    tokens_seen: int
    training_tokens: int
    uniform_loss: float = Field(description="The loss of guessing all 1,024 tokens equally.")
    final_validation_loss: float


class ModelConfigOut(ResponseModel):
    vocab: int
    context: int
    width: int
    layers: int
    heads: int
    hidden: int


class ArchitecturePart(ResponseModel):
    key: str
    title: str
    shape: str
    weights: int


class LmEngineStation(ResponseModel):
    kind: Literal["lm_engine"] = "lm_engine"
    weights: int
    config: ModelConfigOut
    parts: list[ArchitecturePart]
    example: EngineRun
