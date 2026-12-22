"""Training: show the model windows of story text and nudge its weights towards the next token.

Each step takes a batch of random 65-token windows from the training stories. For every position the
model predicts the next token, the loss measures how surprised it was, and Adam moves each weight a
little in the direction that would have made it less surprised. At set steps a checkpoint records
the loss on held-out stories and what the model writes from three fixed prompts, so the journey can
show its writing improve.
"""

import math
import time
from collections.abc import Callable
from dataclasses import dataclass, field

import numpy as np

from glassbox_api.journeys.language_model.model import (
    Adam,
    Array,
    Config,
    Params,
    forward,
    init_params,
    loss_and_grads,
)
from glassbox_api.journeys.language_model.tokenizer import Tokenizer

SAMPLE_PROMPTS = ("Once upon a time", "Lily wanted to", "The little dog")
SAMPLE_TOKENS = 24


@dataclass(frozen=True)
class TrainSettings:
    steps: int = 6000
    batch: int = 32
    peak_lr: float = 3e-3
    final_lr: float = 3e-4
    warmup: int = 100
    seed: int = 2026
    eval_windows: int = 128
    log_every: int = 10
    checkpoints: tuple[int, ...] = (0, 50, 100, 200, 500, 1000, 2000, 4000)


@dataclass(frozen=True)
class CurvePoint:
    step: int
    train_loss: float


@dataclass(frozen=True)
class Sample:
    prompt: str
    text: str


@dataclass(frozen=True)
class CheckpointRecord:
    step: int
    train_loss: float
    validation_loss: float
    samples: list[Sample]


@dataclass
class TrainResult:
    params: Params
    settings: TrainSettings
    curve: list[CurvePoint] = field(default_factory=list)
    checkpoints: list[CheckpointRecord] = field(default_factory=list)
    seconds: float = 0.0
    tokens_seen: int = 0


def learning_rate(step: int, s: TrainSettings) -> float:
    """A linear warm-up to the peak, then a cosine curve down to the final rate."""
    if step < s.warmup:
        return s.peak_lr * (step + 1) / s.warmup
    progress = min(1.0, (step - s.warmup) / max(1, s.steps - 1 - s.warmup))
    return s.final_lr + 0.5 * (s.peak_lr - s.final_lr) * (1.0 + math.cos(math.pi * progress))


def _windows(tokens: Array, cfg: Config, starts: Array) -> Array:
    return np.stack([tokens[i : i + cfg.context + 1] for i in starts]).astype(np.int64)


def eval_windows(tokens: Array, cfg: Config, count: int, seed: int) -> Array:
    """The same ``count`` windows of ``context + 1`` tokens every time, chosen by ``seed``."""
    rng = np.random.default_rng(seed)
    return _windows(tokens, cfg, rng.integers(0, len(tokens) - cfg.context - 1, count))


def validation_loss(params: Params, cfg: Config, windows: Array, chunk: int = 32) -> float:
    """Mean next-token cross-entropy over ``windows``, without computing any gradients."""
    total = 0.0
    for start in range(0, len(windows), chunk):
        part = windows[start : start + chunk]
        logits, _ = forward(params, cfg, part[:, :-1])
        logits = logits.astype(np.float64)
        z = logits - logits.max(-1, keepdims=True)
        logp = z - np.log(np.exp(z).sum(-1, keepdims=True))
        picked = np.take_along_axis(logp, part[:, 1:, None], axis=-1)
        total += float(-picked.sum())
    return total / (len(windows) * cfg.context)


def greedy(params: Params, cfg: Config, tok: Tokenizer, prompt: str, n: int) -> str:
    """What the model writes after ``prompt`` when it always takes its top choice."""
    ids = tok.encode(prompt)
    new: list[int] = []
    for _ in range(n):
        window = np.array([(ids + new)[-cfg.context :]])
        logits, _ = forward(params, cfg, window)
        nxt = int(logits[0, -1].argmax())
        if nxt == tok.end_id:
            break
        new.append(nxt)
    return tok.decode(new)


def train(
    tok: Tokenizer,
    train_tokens: Array,
    val_tokens: Array,
    cfg: Config,
    s: TrainSettings,
    on_log: Callable[[str], None] | None = None,
) -> TrainResult:
    log = on_log or (lambda _msg: None)
    rng = np.random.default_rng(s.seed)
    params = init_params(cfg, s.seed)
    opt = Adam(params, s.peak_lr)
    val_windows = eval_windows(val_tokens, cfg, s.eval_windows, s.seed)
    train_windows = eval_windows(train_tokens, cfg, s.eval_windows, s.seed + 1)
    marks = set(s.checkpoints) | {s.steps}
    result = TrainResult(params=params, settings=s)

    def checkpoint(step: int) -> None:
        record = CheckpointRecord(
            step=step,
            train_loss=validation_loss(params, cfg, train_windows),
            validation_loss=validation_loss(params, cfg, val_windows),
            samples=[Sample(p, greedy(params, cfg, tok, p, SAMPLE_TOKENS)) for p in SAMPLE_PROMPTS],
        )
        result.checkpoints.append(record)
        log(f"checkpoint {step}: validation loss {record.validation_loss:.4f}")

    started = time.perf_counter()
    if 0 in marks:
        checkpoint(0)
    recent: list[float] = []
    for step in range(1, s.steps + 1):
        starts = rng.integers(0, len(train_tokens) - cfg.context - 1, s.batch)
        loss, grads = loss_and_grads(params, cfg, _windows(train_tokens, cfg, starts))
        opt.step(grads, learning_rate(step - 1, s))
        recent.append(loss)
        if step % s.log_every == 0 or step == s.steps:
            mean = sum(recent) / len(recent)
            result.curve.append(CurvePoint(step, mean))
            recent = []
            log(f"step {step}/{s.steps}: loss {mean:.4f}")
        if step in marks:
            checkpoint(step)
    result.seconds = time.perf_counter() - started
    result.tokens_seen = s.steps * s.batch * cfg.context
    return result
