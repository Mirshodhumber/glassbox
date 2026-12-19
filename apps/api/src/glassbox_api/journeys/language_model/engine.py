"""The engine: write text one token at a time, keeping every number each part computes.

The prompt runs through the model once to fill its memory of earlier tokens (the keys and values
attention reads). Then, for each new token, only that one token goes through the parts in order:

    embed → (norm → attention → add → norm → feed-forward → add), twice → final norm → scores → pick

Each part records the token's 64 numbers after it, how many multiply-adds it took (worked out from
the shapes) and how long it took on the server. Attention also records how much each head looked
at every earlier token; the feed-forward part records its 256 neurons.
"""

import math
import time
from dataclasses import dataclass, field
from typing import Literal

import numpy as np

from glassbox_api.journeys.language_model.model import Array, Config, Params, gelu, layer_norm
from glassbox_api.journeys.language_model.tokenizer import Tokenizer

TOP = 10
LAYER_PARTS = ("norm1", "attention", "add1", "norm2", "feed_forward", "add2")


def part_keys(cfg: Config) -> list[str]:
    keys = ["embed"]
    for n in range(1, cfg.layers + 1):
        keys += [f"l{n}.{name}" for name in LAYER_PARTS]
    return [*keys, "final_norm", "scores", "pick"]


PART_KEYS = part_keys(Config())


def multiply_adds(cfg: Config, part: str, context_len: int) -> int:
    """Multiply-adds for one token in ``part``; ``context_len`` counts this token too."""
    d = cfg.width
    kind = part.rsplit(".", 1)[-1]
    if kind in ("embed", "add1", "add2"):
        return d
    if kind in ("norm1", "norm2", "final_norm"):
        return 3 * d
    if kind == "attention":  # queries, keys, values and output (4 d²), then read n earlier tokens
        return 4 * d * d + 2 * context_len * d
    if kind == "feed_forward":
        return 2 * d * cfg.hidden
    if kind == "scores":
        return d * cfg.vocab
    if kind == "pick":
        return cfg.vocab
    raise ValueError(f"unknown part {part!r}")


@dataclass(frozen=True)
class Candidate:
    id: int
    score: float  # the raw score (logit)
    probability: float  # after temperature; at temperature 0, the model's own probability


@dataclass
class Part:
    key: str
    vector: Array | None  # the token's numbers after this part
    multiply_adds: int
    ms: float
    heads: Array | None = None  # attention: one row per head over the tokens so far; rows sum to 1
    neurons: Array | None = None  # feed-forward: the hidden neurons after GELU
    extra: dict[str, Array] = field(default_factory=dict)


@dataclass
class Step:
    position: int
    token_in: int
    parts: list[Part]
    top: list[Candidate]
    picked: Candidate
    draw: float | None
    multiply_adds: int


@dataclass
class Generation:
    prompt: list[int]
    truncated: bool
    steps: list[Step]
    stopped: Literal["length", "end_of_story"]
    prefill_multiply_adds: int
    compute_ms: float


class _Memory:
    """Each layer's keys and values for every token so far, shaped (heads, tokens, head size)."""

    def __init__(self, cfg: Config) -> None:
        empty = np.zeros((cfg.heads, 0, cfg.head_size), dtype=np.float32)
        self.keys = [empty] * cfg.layers
        self.values = [empty] * cfg.layers


def _run_token(
    params: Params, cfg: Config, token: int, position: int, memory: _Memory, record: bool
) -> tuple[Array, list[Part]]:
    """One token through embed and every layer; returns the stream and (if ``record``) its parts."""
    parts: list[Part] = []
    n = position + 1
    clock = time.perf_counter_ns()

    def done(
        key: str,
        vector: Array,
        heads: Array | None = None,
        neurons: Array | None = None,
        extra: dict[str, Array] | None = None,
    ) -> None:
        nonlocal clock
        ms = (time.perf_counter_ns() - clock) / 1e6
        if record:
            mads = multiply_adds(cfg, key, n)
            parts.append(Part(key, vector, mads, ms, heads, neurons, extra or {}))
        clock = time.perf_counter_ns()

    tok_row, pos_row = params["tok_emb"][token], params["pos_emb"][position]
    x = tok_row + pos_row
    done("embed", x, extra={"token": tok_row, "position": pos_row})
    scale = 1.0 / math.sqrt(cfg.head_size)
    for i in range(cfg.layers):
        p = f"l{i}."
        label = f"l{i + 1}."
        h1 = layer_norm(x, params[p + "ln1_g"], params[p + "ln1_b"])
        done(label + "norm1", h1)
        q = (h1 @ params[p + "wq"]).reshape(cfg.heads, cfg.head_size)
        k = (h1 @ params[p + "wk"]).reshape(cfg.heads, 1, cfg.head_size)
        v = (h1 @ params[p + "wv"]).reshape(cfg.heads, 1, cfg.head_size)
        memory.keys[i] = np.concatenate([memory.keys[i], k], axis=1)
        memory.values[i] = np.concatenate([memory.values[i], v], axis=1)
        scores = np.einsum("hs,hns->hn", q, memory.keys[i]) * scale
        weights = np.exp(scores - scores.max(-1, keepdims=True))
        weights /= weights.sum(-1, keepdims=True)
        mixed = np.einsum("hn,hns->hs", weights, memory.values[i]).reshape(cfg.width)
        attended = mixed @ params[p + "wo"]
        done(label + "attention", attended, heads=weights)
        x = x + attended
        done(label + "add1", x)
        h2 = layer_norm(x, params[p + "ln2_g"], params[p + "ln2_b"])
        done(label + "norm2", h2)
        neurons = gelu(h2 @ params[p + "w1"])
        fed = neurons @ params[p + "w2"]
        done(label + "feed_forward", fed, neurons=neurons)
        x = x + fed
        done(label + "add2", x)
    return x, parts


def _since(clock: int) -> float:
    return (time.perf_counter_ns() - clock) / 1e6


class Writer:
    """Writes one token per call to ``next_step``, so a caller can record each token as it goes.

    ``Writer(...)`` tokenizes the text; ``read_prompt()`` runs the prompt through the model to fill
    its memory; each ``next_step()`` writes one token and returns its ``Step``, or ``None`` when the
    writing is finished. ``result()`` gathers everything into a ``Generation``.
    """

    def __init__(
        self,
        params: Params,
        cfg: Config,
        tok: Tokenizer,
        text: str,
        max_new_tokens: int,
        temperature: float,
        seed: int | None,
    ) -> None:
        clock = time.perf_counter_ns()
        if not 1 <= max_new_tokens < cfg.context:
            raise ValueError(f"max_new_tokens must be between 1 and {cfg.context - 1}")
        encoded = tok.encode(text)
        if not encoded:
            raise ValueError("the text has no tokens")
        self.params, self.cfg, self.tok = params, cfg, tok
        self.max_new_tokens, self.temperature = max_new_tokens, temperature
        self.prompt = encoded[-(cfg.context - max_new_tokens) :]
        self.truncated = len(self.prompt) < len(encoded)
        self.steps: list[Step] = []
        self.stopped: Literal["length", "end_of_story"] = "length"
        self.prefill_multiply_adds = 0
        self._rng = np.random.default_rng(seed)
        self._memory = _Memory(cfg)
        self._token, self._position = self.prompt[-1], len(self.prompt) - 1
        self._finished = False
        self._ms = _since(clock)

    @property
    def finished(self) -> bool:
        return self._finished

    def read_prompt(self) -> int:
        """Run every prompt token but the last through the model; returns the multiply-adds."""
        clock = time.perf_counter_ns()
        layer_keys = part_keys(self.cfg)[:-3]  # embed and the layers; no final norm, scores, pick
        for position, token in enumerate(self.prompt[:-1]):
            _run_token(self.params, self.cfg, token, position, self._memory, record=False)
            self.prefill_multiply_adds += sum(
                multiply_adds(self.cfg, key, position + 1) for key in layer_keys
            )
        self._ms += _since(clock)
        return self.prefill_multiply_adds

    def next_step(self) -> Step | None:
        if self._finished:
            return None
        started = time.perf_counter_ns()
        params, cfg = self.params, self.cfg
        position, token = self._position, self._token
        n = position + 1
        x, parts = _run_token(params, cfg, token, position, self._memory, record=True)
        clock = time.perf_counter_ns()
        xf = layer_norm(x, params["lnf_g"], params["lnf_b"])
        parts.append(Part("final_norm", xf, multiply_adds(cfg, "final_norm", n), _since(clock)))
        clock = time.perf_counter_ns()
        logits = (params["tok_emb"] @ xf).astype(np.float64)
        parts.append(Part("scores", None, multiply_adds(cfg, "scores", n), _since(clock)))

        clock = time.perf_counter_ns()
        scaled = logits / self.temperature if self.temperature > 0 else logits
        probs = np.exp(scaled - scaled.max())
        probs /= probs.sum()
        order = np.argsort(-probs, kind="stable")
        draw: float | None = None
        if self.temperature > 0:
            draw = float(self._rng.random())
            index = int(np.searchsorted(np.cumsum(probs[order]), draw, side="right"))
            choice = int(order[min(index, len(order) - 1)])
        else:
            choice = int(order[0])
        parts.append(Part("pick", None, multiply_adds(cfg, "pick", n), _since(clock)))

        step = Step(
            position=position,
            token_in=token,
            parts=parts,
            top=[Candidate(int(i), float(logits[i]), float(probs[i])) for i in order[:TOP]],
            picked=Candidate(choice, float(logits[choice]), float(probs[choice])),
            draw=draw,
            multiply_adds=sum(p.multiply_adds for p in parts),
        )
        self.steps.append(step)
        if choice == self.tok.end_id:
            self.stopped = "end_of_story"
            self._finished = True
        elif len(self.steps) == self.max_new_tokens:
            self._finished = True
        self._token, self._position = choice, position + 1
        self._ms += _since(started)
        return step

    def result(self) -> Generation:
        return Generation(
            prompt=self.prompt,
            truncated=self.truncated,
            steps=self.steps,
            stopped=self.stopped,
            prefill_multiply_adds=self.prefill_multiply_adds,
            compute_ms=self._ms,
        )


def generate(
    params: Params,
    cfg: Config,
    tok: Tokenizer,
    text: str,
    max_new_tokens: int,
    temperature: float,
    seed: int | None,
) -> Generation:
    writer = Writer(params, cfg, tok, text, max_new_tokens, temperature, seed)
    writer.read_prompt()
    while writer.next_step() is not None:
        pass
    return writer.result()
