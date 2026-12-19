"""The transformer: the same design as the models behind today's chatbots, at a tiny size.

Each token becomes a list of 64 numbers (its embedding plus its position). Two layers then update
those numbers. In each layer, attention lets a token read the tokens before it, and a feed-forward
network lets it think about what it read. A final step scores every token in the vocabulary as the
next one. Training nudges all 168,576 weights so the right next token scores higher.

Everything here is plain NumPy: the forward pass, and the backward pass that computes how each
weight should change, written out by hand so every step can be read.
"""

import math
from dataclasses import dataclass
from typing import Any

import numpy as np
import numpy.typing as npt

Array = npt.NDArray[Any]
Params = dict[str, Array]

EPS = 1e-5
GELU_C = math.sqrt(2.0 / math.pi)


@dataclass(frozen=True)
class Config:
    vocab: int = 1024
    context: int = 64
    width: int = 64
    layers: int = 2
    heads: int = 4
    hidden: int = 256

    @property
    def head_size(self) -> int:
        return self.width // self.heads


def init_params(cfg: Config, seed: int, dtype: type = np.float32) -> Params:
    """Small random weights; the two projections that write into the stream start smaller still."""
    rng = np.random.default_rng(seed)
    d = cfg.width

    def normal(*shape: int, scale: float = 0.02) -> Array:
        return rng.normal(0.0, scale, shape).astype(dtype)

    p: Params = {"tok_emb": normal(cfg.vocab, d), "pos_emb": normal(cfg.context, d)}
    out_scale = 0.02 / math.sqrt(2 * cfg.layers)
    for i in range(cfg.layers):
        p[f"l{i}.ln1_g"] = np.ones(d, dtype)
        p[f"l{i}.ln1_b"] = np.zeros(d, dtype)
        p[f"l{i}.wq"] = normal(d, d)
        p[f"l{i}.wk"] = normal(d, d)
        p[f"l{i}.wv"] = normal(d, d)
        p[f"l{i}.wo"] = normal(d, d, scale=out_scale)
        p[f"l{i}.ln2_g"] = np.ones(d, dtype)
        p[f"l{i}.ln2_b"] = np.zeros(d, dtype)
        p[f"l{i}.w1"] = normal(d, cfg.hidden)
        p[f"l{i}.w2"] = normal(cfg.hidden, d, scale=out_scale)
    p["lnf_g"] = np.ones(d, dtype)
    p["lnf_b"] = np.zeros(d, dtype)
    return p


def count_weights(params: Params) -> int:
    return sum(int(v.size) for v in params.values())


# ── The building blocks (the engine reuses these one token at a time) ──────────────────────────


def softmax(x: Array, axis: int = -1) -> Array:
    z = np.exp(x - x.max(axis=axis, keepdims=True))
    return z / z.sum(axis=axis, keepdims=True)


def _norm(x: Array, g: Array, b: Array) -> tuple[Array, Array, Array]:
    mean = x.mean(-1, keepdims=True)
    centred = x - mean
    rstd = 1.0 / np.sqrt((centred * centred).mean(-1, keepdims=True) + EPS)
    xhat = centred * rstd
    return xhat * g + b, xhat, rstd


def layer_norm(x: Array, g: Array, b: Array) -> Array:
    """Shift and scale a token's numbers to mean 0 and spread 1, then apply learned gains."""
    return _norm(x, g, b)[0]


def gelu(x: Array) -> Array:
    """A smooth switch: keeps positive values, squashes negative ones towards 0."""
    return 0.5 * x * (1.0 + np.tanh(GELU_C * (x + 0.044715 * x * x * x)))


def _gelu_grad(x: Array) -> Array:
    t = np.tanh(GELU_C * (x + 0.044715 * x * x * x))
    return 0.5 * (1.0 + t) + 0.5 * x * (1.0 - t * t) * GELU_C * (1.0 + 3 * 0.044715 * x * x)


def _split(x: Array, cfg: Config) -> Array:
    b, t, _ = x.shape
    return x.reshape(b, t, cfg.heads, cfg.head_size).transpose(0, 2, 1, 3)


def _merge(x: Array) -> Array:
    b, h, t, s = x.shape
    return x.transpose(0, 2, 1, 3).reshape(b, t, h * s)


# ── Forward pass ───────────────────────────────────────────────────────────────────────────────


@dataclass
class LayerCache:
    ln1: tuple[Array, Array, Array]
    q: Array
    k: Array
    v: Array
    att: Array
    mixed: Array
    ln2: tuple[Array, Array, Array]
    h: Array
    a: Array


@dataclass
class Cache:
    ids: Array
    layers: list[LayerCache]
    lnf: tuple[Array, Array, Array]


def _layer(x: Array, p: Params, cfg: Config, i: int) -> tuple[Array, LayerCache]:
    ln1 = _norm(x, p[f"l{i}.ln1_g"], p[f"l{i}.ln1_b"])
    q = _split(ln1[0] @ p[f"l{i}.wq"], cfg)
    k = _split(ln1[0] @ p[f"l{i}.wk"], cfg)
    v = _split(ln1[0] @ p[f"l{i}.wv"], cfg)
    scores = q @ k.transpose(0, 1, 3, 2) * (1.0 / math.sqrt(cfg.head_size))
    t = x.shape[1]
    scores[:, :, np.triu(np.ones((t, t), dtype=bool), 1)] = -np.inf  # no peeking ahead
    att = softmax(scores)
    mixed = _merge(att @ v)
    x1 = x + mixed @ p[f"l{i}.wo"]
    ln2 = _norm(x1, p[f"l{i}.ln2_g"], p[f"l{i}.ln2_b"])
    h = ln2[0] @ p[f"l{i}.w1"]
    a = gelu(h)
    x2 = x1 + a @ p[f"l{i}.w2"]
    return x2, LayerCache(ln1, q, k, v, att, mixed, ln2, h, a)


def forward(params: Params, cfg: Config, ids: Array) -> tuple[Array, Cache]:
    """Next-token scores at every position: ``ids`` (batch, time) to logits (batch, time, vocab)."""
    t = ids.shape[1]
    if t > cfg.context:
        raise ValueError(f"at most {cfg.context} tokens fit in the context")
    x = params["tok_emb"][ids] + params["pos_emb"][:t]
    layers = []
    for i in range(cfg.layers):
        x, lc = _layer(x, params, cfg, i)
        layers.append(lc)
    lnf = _norm(x, params["lnf_g"], params["lnf_b"])
    logits = lnf[0] @ params["tok_emb"].T
    return logits, Cache(ids, layers, lnf)


# ── Backward pass ──────────────────────────────────────────────────────────────────────────────


def _norm_back(dy: Array, cache: tuple[Array, Array, Array], g: Array) -> tuple[Array, ...]:
    _, xhat, rstd = cache
    axes = tuple(range(dy.ndim - 1))
    dxhat = dy * g
    dx = rstd * (
        dxhat - dxhat.mean(-1, keepdims=True) - xhat * (dxhat * xhat).mean(-1, keepdims=True)
    )
    return dx, (dy * xhat).sum(axes), dy.sum(axes)


def _flat(x: Array) -> Array:
    return x.reshape(-1, x.shape[-1])


def _layer_back(dx2: Array, p: Params, cfg: Config, i: int, c: LayerCache, g: Params) -> Array:
    n = f"l{i}."
    # feed-forward: x2 = x1 + gelu(ln2(x1) @ w1) @ w2
    g[n + "w2"] = _flat(c.a).T @ _flat(dx2)
    dh = (dx2 @ p[n + "w2"].T) * _gelu_grad(c.h)
    g[n + "w1"] = _flat(c.ln2[0]).T @ _flat(dh)
    dx1, g[n + "ln2_g"], g[n + "ln2_b"] = _norm_back(dh @ p[n + "w1"].T, c.ln2, p[n + "ln2_g"])
    dx1 = dx1 + dx2
    # attention: x1 = x + merge(softmax(q k^T / sqrt(s)) v) @ wo
    g[n + "wo"] = _flat(c.mixed).T @ _flat(dx1)
    dmix = _split(dx1 @ p[n + "wo"].T, cfg)
    datt = dmix @ c.v.transpose(0, 1, 3, 2)
    dv = c.att.transpose(0, 1, 3, 2) @ dmix
    ds = c.att * (datt - (datt * c.att).sum(-1, keepdims=True)) * (1.0 / math.sqrt(cfg.head_size))
    dq, dk = _merge(ds @ c.k), _merge(ds.transpose(0, 1, 3, 2) @ c.q)
    dv = _merge(dv)
    xl = _flat(c.ln1[0])
    g[n + "wq"], g[n + "wk"], g[n + "wv"] = xl.T @ _flat(dq), xl.T @ _flat(dk), xl.T @ _flat(dv)
    dln1 = dq @ p[n + "wq"].T + dk @ p[n + "wk"].T + dv @ p[n + "wv"].T
    dx, g[n + "ln1_g"], g[n + "ln1_b"] = _norm_back(dln1, c.ln1, p[n + "ln1_g"])
    return dx + dx1


def loss_and_grads(params: Params, cfg: Config, ids: Array) -> tuple[float, Params]:
    """Mean next-token cross-entropy over ``ids`` (batch, time + 1), and its gradient."""
    inputs, targets = ids[:, :-1], ids[:, 1:]
    logits, c = forward(params, cfg, inputs)
    b, t, _ = logits.shape
    z = logits - logits.max(-1, keepdims=True)
    logp = z - np.log(np.exp(z).sum(-1, keepdims=True))
    bi, ti = np.arange(b)[:, None], np.arange(t)[None, :]
    loss = float(-logp[bi, ti, targets].mean())

    dlogits = np.exp(logp)
    dlogits[bi, ti, targets] -= 1.0
    dlogits /= b * t
    g: Params = {k: np.zeros_like(v) for k, v in params.items()}
    g["tok_emb"] += _flat(dlogits).T @ _flat(c.lnf[0])  # the output shares the embedding
    dx, g["lnf_g"], g["lnf_b"] = _norm_back(dlogits @ params["tok_emb"], c.lnf, params["lnf_g"])
    for i in reversed(range(cfg.layers)):
        dx = _layer_back(dx, params, cfg, i, c.layers[i], g)
    np.add.at(g["tok_emb"], c.ids, dx)
    g["pos_emb"][:t] = dx.sum(0)
    return loss, g


# ── Optimiser ──────────────────────────────────────────────────────────────────────────────────


class Adam:
    """Adam: each weight moves by its recent average gradient, scaled by how noisy it has been."""

    def __init__(
        self,
        params: Params,
        lr: float,
        betas: tuple[float, float] = (0.9, 0.95),
        eps: float = 1e-8,
        clip: float = 1.0,
    ) -> None:
        self.params = params
        self.lr = lr
        self.betas = betas
        self.eps = eps
        self.clip = clip
        self.m = {k: np.zeros_like(v) for k, v in params.items()}
        self.v = {k: np.zeros_like(v) for k, v in params.items()}
        self.t = 0

    def step(self, grads: Params, lr: float | None = None) -> float:
        """Update the weights in place; returns the gradient's size before clipping."""
        lr = self.lr if lr is None else lr
        norm = math.sqrt(sum(float((g.astype(np.float64) ** 2).sum()) for g in grads.values()))
        scale = min(1.0, self.clip / (norm + 1e-12))
        self.t += 1
        b1, b2 = self.betas
        fix1, fix2 = 1.0 - b1**self.t, 1.0 - b2**self.t
        for k, p in self.params.items():
            grad = grads[k] * scale
            m, v = self.m[k], self.v[k]
            m *= b1
            m += (1.0 - b1) * grad
            v *= b2
            v += (1.0 - b2) * grad * grad
            p -= lr * (m / fix1) / (np.sqrt(v / fix2) + self.eps)
        return norm
