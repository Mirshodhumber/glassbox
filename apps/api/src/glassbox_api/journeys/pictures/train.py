"""Training: spoil real digits with static and teach the network to undo it.

Each round takes a batch of the 6,000 training digits, a random time for each, and fresh static. The
recipe spoils each digit to that time and says what the right answer is; the loss is how far the
network's 784 answers are from it, and Adam nudges every weight to shrink that. One digit in seven
loses its word, so the same network also learns to draw with no words, which guidance needs.

At set rounds a checkpoint records the loss on the 1,000 test digits and what the machine draws
from fixed static, so the page can show it learning.
"""

import math
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from functools import partial

import numpy as np
import numpy.typing as npt

from glassbox_api.journeys.digits import dataset
from glassbox_api.journeys.pictures.model import (
    NO_WORD,
    Adam,
    Array,
    Config,
    Params,
    forward,
    init_params,
    loss_and_grads,
)
from glassbox_api.journeys.pictures.random import Static
from glassbox_api.journeys.pictures.recipes import Recipe, draw, network, spoil, training_times

SAMPLE_SEED = 7
"""Where the checkpoint drawings' static comes from: one per word, the same at every checkpoint."""
SAMPLE_STEPS = 50
SAMPLE_PUSH = 3.0


@dataclass(frozen=True)
class TrainSettings:
    rounds: int = 40_000
    batch: int = 128
    peak_lr: float = 1e-3
    final_lr: float = 1e-4
    warmup: int = 200
    forget_word: float = 1 / 7
    seed: int = 2026
    checkpoints: tuple[int, ...] = (0, 100, 300, 1000, 3000, 10_000, 20_000)


@dataclass(frozen=True)
class CheckpointRecord:
    round: int
    test_loss: float
    drawings: list[list[int]]
    """One picture per word, 0 to 9: 784 ink levels each, 0 (paper) to 255 (ink)."""


@dataclass
class TrainResult:
    params: Params
    settings: TrainSettings
    checkpoints: list[CheckpointRecord] = field(default_factory=list)
    seconds: float = 0.0


def learning_rate(step: int, s: TrainSettings) -> float:
    """A linear warm-up to the peak, then a cosine curve down to the final rate."""
    if step < s.warmup:
        return s.peak_lr * (step + 1) / s.warmup
    progress = min(1.0, (step - s.warmup) / max(1, s.rounds - 1 - s.warmup))
    return s.final_lr + 0.5 * (s.peak_lr - s.final_lr) * (1.0 + math.cos(math.pi * progress))


def to_pixels(scaled: npt.NDArray[np.uint8]) -> Array:
    """Digits as the network sees them: -1 is paper, 1 is full ink."""
    return (scaled.reshape(len(scaled), -1).astype(np.float32) / np.float32(127.5) - 1.0).astype(
        np.float32
    )


def to_ink(picture: Array) -> list[int]:
    return [int(v) for v in np.round((np.clip(picture, -1.0, 1.0) + 1.0) * 127.5).astype(np.int64)]


def test_loss(recipe: Recipe, params: Params, cfg: Config, seed: int) -> float:
    """The loss on the 1,000 test digits, each at a fixed time and with fixed static."""
    digits = dataset.load()
    rng = np.random.default_rng(seed)
    clean = to_pixels(digits.x_test)
    times = training_times(recipe, rng, len(clean))
    noise = rng.standard_normal(clean.shape).astype(np.float32)
    spoiled, target = spoil(recipe, clean, noise, times)
    out, _ = forward(params, cfg, spoiled, times, digits.y_test)
    return float(np.mean((out - target).astype(np.float64) ** 2))


def drawings(recipe: Recipe, params: Params, cfg: Config) -> list[list[int]]:
    net = network(params, cfg)
    out = []
    for word in range(10):
        fresh = partial(Static(SAMPLE_SEED * 100 + word).picture, cfg.pixels)
        moments = draw(recipe, net, fresh(), word, SAMPLE_PUSH, SAMPLE_STEPS, fresh)
        out.append(to_ink(moments[-1].picture))
    return out


def train(
    recipe: Recipe, cfg: Config, s: TrainSettings, on_log: Callable[[str], None] | None = None
) -> TrainResult:
    log = on_log or (lambda _msg: None)
    digits = dataset.load()
    clean_all = to_pixels(digits.x_train)
    rng = np.random.default_rng(s.seed)
    params = init_params(cfg, s.seed)
    opt = Adam(params)
    result = TrainResult(params=params, settings=s)
    marks = set(s.checkpoints) | {s.rounds}
    started = time.perf_counter()
    average: float | None = None
    for step in range(s.rounds + 1):
        if step in marks:
            record = CheckpointRecord(
                step, test_loss(recipe, params, cfg, s.seed + 1), drawings(recipe, params, cfg)
            )
            result.checkpoints.append(record)
            log(f"{recipe} round {step}: test loss {record.test_loss:.4f}")
        if step == s.rounds:
            break
        pick = rng.integers(0, len(clean_all), s.batch)
        words = digits.y_train[pick].copy()
        words[rng.random(s.batch) < s.forget_word] = NO_WORD
        times = training_times(recipe, rng, s.batch)
        noise = rng.standard_normal((s.batch, cfg.pixels)).astype(np.float32)
        spoiled, target = spoil(recipe, clean_all[pick], noise, times)
        loss, grads = loss_and_grads(params, cfg, spoiled, times, words, target)
        opt.step(grads, learning_rate(step, s))
        average = loss if average is None else 0.99 * average + 0.01 * loss
        if step % 1000 == 0:
            log(f"{recipe} round {step}: training loss {average:.4f}")
    result.seconds = time.perf_counter() - started
    return result
