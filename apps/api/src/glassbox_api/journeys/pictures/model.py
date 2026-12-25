"""The network inside the picture machine, written out in NumPy with its gradients by hand.

It looks at a noisy 28x28 picture, the time on the clock (how noisy the picture is) and a word
(one of the ten digits, or none), and answers with 784 numbers, one per pixel. What those numbers
mean depends on the recipe it was trained with (see ``recipes.py``): the noise it thinks was added,
or the direction from the picture towards the noise.

    clue  = clock(time) @ clock + words[word]                       one row of ``width`` numbers
    h     = silu(pixels @ pixels_in + in_bias + clue)
    h     = h + silu(h @ up + up_bias + clue) @ down + down_bias    once per block
    out   = h @ pixels_out + out_bias + pixels * (clock(time) @ pass_through)

The last term lets each pixel pass straight through, by an amount that depends on the time. Without
it, 784 answers would have to squeeze through ``width`` numbers, and the static, which has no
pattern, can't be squeezed.

Small on purpose: about 730,000 numbers, so it can run in a browser in milliseconds.
"""

import math
from dataclasses import dataclass
from typing import Any

import numpy as np
import numpy.typing as npt

Array = npt.NDArray[np.floating[Any]]
"""Numbers at any precision: float32 to train, float64 for the drawings the website must match."""
Params = dict[str, Array]

NO_WORD = 10
"""The word index that means "no words at all": how the machine draws when it isn't told what."""


@dataclass(frozen=True)
class Config:
    side: int = 28
    width: int = 256
    blocks: int = 2
    clock: int = 64
    words: int = 11

    @property
    def pixels(self) -> int:
        return self.side * self.side


def clock(times: npt.NDArray[np.floating], size: int) -> Array:
    """Each time from 0 to 1 as ``size`` waves of different speeds, to tell times apart."""
    half = size // 2
    speeds = np.exp(-math.log(10000.0) * np.arange(half, dtype=np.float64) / half)
    angles = 1000.0 * np.asarray(times, dtype=np.float64)[:, None] * speeds[None, :]
    return np.concatenate([np.sin(angles), np.cos(angles)], axis=1).astype(np.float32)


def silu(x: Array) -> Array:
    """x times a smooth switch: about x when x is large, about 0 when it is very negative."""
    return (x / (1.0 + np.exp(-x))).astype(x.dtype)


def _silu_slope(x: Array) -> Array:
    s = 1.0 / (1.0 + np.exp(-x))
    return (s * (1.0 + x * (1.0 - s))).astype(x.dtype)


def init_params(cfg: Config, seed: int) -> Params:
    rng = np.random.default_rng(seed)

    def table(rows: int, cols: int, scale: float) -> Array:
        return (rng.standard_normal((rows, cols)) * scale).astype(np.float32)

    w = cfg.width
    params: Params = {
        "pixels_in": table(cfg.pixels, w, 1 / math.sqrt(cfg.pixels)),
        "in_bias": np.zeros(w, np.float32),
        "clock": table(cfg.clock, w, 1 / math.sqrt(cfg.clock)),
        "words": table(cfg.words, w, 0.5),
    }
    for b in range(cfg.blocks):
        params[f"block{b}.up"] = table(w, w, 1 / math.sqrt(w))
        params[f"block{b}.up_bias"] = np.zeros(w, np.float32)
        params[f"block{b}.down"] = table(w, w, 0.1 / math.sqrt(w))
        params[f"block{b}.down_bias"] = np.zeros(w, np.float32)
    params["pixels_out"] = table(w, cfg.pixels, 0.1 / math.sqrt(w))
    params["out_bias"] = np.zeros(cfg.pixels, np.float32)
    params["pass_through"] = np.zeros((cfg.clock, cfg.pixels), np.float32)
    return params


def count_weights(params: Params) -> int:
    return sum(int(v.size) for v in params.values())


@dataclass
class Cache:
    """What the backward pass needs from the forward one."""

    x: Array
    waves: Array
    words: npt.NDArray[np.int64]
    first: Array
    hs: list[Array]
    ups: list[Array]


def forward(
    params: Params,
    cfg: Config,
    x: Array,
    times: npt.NDArray[np.floating],
    words: npt.NDArray[np.integer],
) -> tuple[Array, Cache]:
    """The network's 784 answers for each picture in ``x`` (shape: pictures x 784)."""
    word_ids = np.asarray(words, dtype=np.int64)
    waves = clock(np.asarray(times), cfg.clock)
    clue = waves @ params["clock"] + params["words"][word_ids]
    first = x @ params["pixels_in"] + params["in_bias"] + clue
    h = silu(first)
    hs: list[Array] = [h]
    ups: list[Array] = []
    for b in range(cfg.blocks):
        up = h @ params[f"block{b}.up"] + params[f"block{b}.up_bias"] + clue
        h = h + silu(up) @ params[f"block{b}.down"] + params[f"block{b}.down_bias"]
        ups.append(up)
        hs.append(h)
    out = h @ params["pixels_out"] + params["out_bias"] + x * (waves @ params["pass_through"])
    return out, Cache(x, waves, word_ids, first, hs, ups)


def loss_and_grads(
    params: Params,
    cfg: Config,
    x: Array,
    times: npt.NDArray[np.floating],
    words: npt.NDArray[np.integer],
    target: Array,
) -> tuple[float, Params]:
    """Mean squared distance between the answers and ``target``, and how each weight moves it."""
    out, c = forward(params, cfg, x, times, words)
    diff = out - target
    loss = float(np.mean(diff.astype(np.float64) ** 2))
    d_out = (2.0 / diff.size) * diff
    g: Params = {
        "pixels_out": c.hs[-1].T @ d_out,
        "out_bias": d_out.sum(0),
        "pass_through": c.waves.T @ (d_out * c.x),
    }
    d_h = d_out @ params["pixels_out"].T
    d_clue = np.zeros_like(d_h)
    for b in reversed(range(cfg.blocks)):
        up = c.ups[b]
        act = silu(up)
        g[f"block{b}.down"] = act.T @ d_h
        g[f"block{b}.down_bias"] = d_h.sum(0)
        d_up = (d_h @ params[f"block{b}.down"].T) * _silu_slope(up)
        g[f"block{b}.up"] = c.hs[b].T @ d_up
        g[f"block{b}.up_bias"] = d_up.sum(0)
        d_clue += d_up
        d_h = d_h + d_up @ params[f"block{b}.up"].T
    d_first = d_h * _silu_slope(c.first)
    g["pixels_in"] = c.x.T @ d_first
    g["in_bias"] = d_first.sum(0)
    d_clue += d_first
    g["clock"] = c.waves.T @ d_clue
    d_words = np.zeros_like(params["words"])
    np.add.at(d_words, c.words, d_clue)
    g["words"] = d_words
    return loss, g


class Adam:
    """Adam: each weight moves by its recent average gradient, scaled by how noisy it has been."""

    def __init__(
        self,
        params: Params,
        betas: tuple[float, float] = (0.9, 0.999),
        eps: float = 1e-8,
        clip: float = 1.0,
    ) -> None:
        self.params = params
        self.betas = betas
        self.eps = eps
        self.clip = clip
        self.m = {k: np.zeros_like(v) for k, v in params.items()}
        self.v = {k: np.zeros_like(v) for k, v in params.items()}
        self.t = 0

    def step(self, grads: Params, lr: float) -> float:
        """Update the weights in place; returns the gradient's size before clipping."""
        norm = math.sqrt(sum(float((g.astype(np.float64) ** 2).sum()) for g in grads.values()))
        scale = min(1.0, self.clip / (norm + 1e-12))
        self.t += 1
        b1, b2 = self.betas
        fix1, fix2 = 1.0 - b1**self.t, 1.0 - b2**self.t
        for k, p in self.params.items():
            grad = grads[k] * scale
            self.m[k] = b1 * self.m[k] + (1 - b1) * grad
            self.v[k] = b2 * self.v[k] + (1 - b2) * grad * grad
            p -= (lr * (self.m[k] / fix1) / (np.sqrt(self.v[k] / fix2) + self.eps)).astype(
                np.float32
            )
        return norm
