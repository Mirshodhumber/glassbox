"""The data behind each station of Journey 3, computed from the stories and the shipped model."""

import math
from collections.abc import Callable, Sequence
from functools import cache
from typing import Any

import numpy as np

from glassbox_api.journeys.language_model.corpus import load_stories
from glassbox_api.journeys.language_model.engine import PART_KEYS, Generation, generate
from glassbox_api.journeys.language_model.model import Config
from glassbox_api.journeys.language_model.reference import (
    reference,
    train_tokens,
    validation_tokens,
)
from glassbox_api.journeys.language_model.tokenizer import BYTES, Tokenizer, WordSplit
from glassbox_api.journeys.lm_models import (
    ArchitecturePart,
    CandidateOut,
    CheckpointOut,
    CurvePointOut,
    EnginePartOut,
    EngineRun,
    EngineStepOut,
    LmEngineStation,
    LmLearningStation,
    LmStoriesStation,
    LmTokensStation,
    MergeOut,
    ModelConfigOut,
    SampleOut,
    TokenCount,
    TokenizeResult,
    TokenPiece,
    TrainingSettingsOut,
    WordSplitOut,
)
from glassbox_api.journeys.models import StationSummary
from glassbox_api.journeys.station_data import StationData

TOKENS_EXAMPLE = "Once upon a time, a tiny robot named Zib found a shiny blueberry."
ENGINE_PROMPT = "Once upon a time"
ENGINE_TOKENS = 16
# The example opens at the page's default temperature, so its random draws are there to see.
ENGINE_TEMPERATURE = 0.8
ENGINE_SEED = 2026
X = "\u00d7"  # the multiplication sign, for shapes such as "64 by 256"

STATIONS = (
    StationSummary(
        slug="stories",
        order=1,
        title="The stories",
        summary="8,000 short stories written for young children. Everything the model knows "
        "about language comes from these.",
    ),
    StationSummary(
        slug="tokens",
        order=2,
        title="Tokens",
        summary="Before a model can read, text becomes numbers: 1,024 pieces learned from the "
        "stories, from single letters to whole words.",
    ),
    StationSummary(
        slug="learning",
        order=3,
        title="Learning",
        summary="Millions of guesses at the next token, each one corrected. Watch the loss fall "
        "and the writing turn from one repeated word into sentences.",
    ),
    StationSummary(
        slug="engine",
        order=4,
        title="The engine",
        summary="Type the start of a story, then follow one token through every calculation "
        "until the next word comes out.",
    ),
)

_LAYER_TITLES = {
    "norm1": "normalise",
    "attention": "attention",
    "add1": "add attention",
    "norm2": "normalise",
    "feed_forward": "feed-forward",
    "add2": "add feed-forward",
}
_TITLES = {
    "embed": "Embed",
    "final_norm": "Final normalise",
    "scores": "Score every token",
    "pick": "Pick the next token",
}


def part_title(key: str) -> str:
    if key in _TITLES:
        return _TITLES[key]
    layer, name = key.split(".", 1)
    return f"Layer {layer[1:]} · {_LAYER_TITLES[name]}"


def _shape(cfg: Config, key: str) -> tuple[str, int]:
    d, kind = cfg.width, key.rsplit(".", 1)[-1]
    if kind == "embed":
        return (
            f"token table {cfg.vocab:,} {X} {d} + position table {cfg.context} {X} {d}",
            (cfg.vocab + cfg.context) * d,
        )
    if kind in ("norm1", "norm2", "final_norm"):
        return f"{d} gains + {d} shifts", 2 * d
    if kind == "attention":
        return (
            f"{cfg.heads} heads of {cfg.head_size}; query, key, value and output, {d} {X} {d} each",
            4 * d * d,
        )
    if kind == "feed_forward":
        return f"{d} {X} {cfg.hidden}, then {cfg.hidden} {X} {d}", 2 * d * cfg.hidden
    if kind == "scores":
        return f"reuses the token table, {cfg.vocab:,} {X} {d}", 0
    return "no weights", 0


def _r(values: Any) -> list[float]:
    rounded: list[float] = np.round(np.asarray(values, dtype=np.float64), 4).tolist()
    return rounded


def _piece(tok: Tokenizer, token: int) -> TokenPiece:
    return TokenPiece(id=token, text=tok.token_text(token))


# Longer than any word in the stories: such a word shows only its bytes and its final tokens, since
# a run of random letters can take dozens of merges, each repeating hundreds of tokens.
EVERY_MERGE_BYTES = 24


def _word_split(tok: Tokenizer, word: WordSplit) -> WordSplitOut:
    stages = word.stages
    if len(stages[0]) > EVERY_MERGE_BYTES and len(stages) > 2:
        stages = [stages[0], stages[-1]]
    return WordSplitOut(
        text=word.text,
        stages=[[_piece(tok, t) for t in st] for st in stages],
        merges=len(word.stages) - 1,
    )


def tokenize_result(tok: Tokenizer, text: str) -> TokenizeResult:
    return TokenizeResult(
        tokens=[_piece(tok, t) for t in tok.encode(text)],
        words=[_word_split(tok, w) for w in tok.explain(text)],
        characters=len(text),
        bytes=len(text.encode("utf-8")),
    )


def to_engine_run(
    gen: Generation, tok: Tokenizer, temperature: float, run_id: str | None
) -> EngineRun:
    def candidate(c: Any) -> CandidateOut:
        return CandidateOut(
            id=c.id, text=tok.token_text(c.id), score=round(c.score, 4), probability=c.probability
        )

    steps = [
        EngineStepOut(
            position=s.position,
            token_in=_piece(tok, s.token_in),
            parts=[
                EnginePartOut(
                    key=p.key,
                    title=part_title(p.key),
                    vector=None if p.vector is None else _r(p.vector),
                    token_row=_r(p.extra["token"]) if "token" in p.extra else None,
                    position_row=_r(p.extra["position"]) if "position" in p.extra else None,
                    heads=None if p.heads is None else [_r(row) for row in p.heads],
                    neurons=None if p.neurons is None else _r(p.neurons),
                    multiply_adds=p.multiply_adds,
                    ms=round(p.ms, 4),
                )
                for p in s.parts
            ],
            top=[candidate(c) for c in s.top],
            picked=candidate(s.picked),
            draw=None if s.draw is None else round(s.draw, 4),
            multiply_adds=s.multiply_adds,
        )
        for s in gen.steps
    ]
    written = [s.picked.id for s in gen.steps if s.picked.id != tok.end_id]
    return EngineRun(
        run_id=run_id,
        prompt=[_piece(tok, t) for t in gen.prompt],
        truncated=gen.truncated,
        steps=steps,
        stopped=gen.stopped,
        text=tok.decode(written),
        prefill_multiply_adds=gen.prefill_multiply_adds,
        compute_ms=round(gen.compute_ms, 3),
        temperature=temperature,
    )


def _byte_count(stories: Sequence[str]) -> int:
    return sum(len(s.encode("utf-8")) for s in stories)


@cache
def stories() -> LmStoriesStation:
    s, tok = load_stories(), reference().tok
    ids = train_tokens()
    counts = np.bincount(ids, minlength=tok.vocab_size)
    counts[tok.end_id] = 0
    common = [int(i) for i in np.argsort(-counts, kind="stable")[:30]]
    return LmStoriesStation(
        stories=len(s.train) + len(s.validation),
        train_stories=len(s.train),
        validation_stories=len(s.validation),
        characters=sum(len(x) for x in s.train) + sum(len(x) for x in s.validation),
        tokens=len(ids) + len(validation_tokens()),
        examples=[story for story in s.train if 250 <= len(story) <= 600][:3],
        common_tokens=[TokenCount(token=_piece(tok, i), count=int(counts[i])) for i in common],
    )


@cache
def tokens() -> LmTokensStation:
    tok, ids = reference().tok, train_tokens()
    story_tokens = int((ids != tok.end_id).sum())
    merged = range(BYTES, BYTES + len(tok.merges))
    longest = sorted(merged, key=lambda i: (-len(tok.pieces[i]), i))[:16]
    return LmTokensStation(
        vocab_size=tok.vocab_size,
        merges=len(tok.merges),
        bytes_per_token=round(_byte_count(load_stories().train) / story_tokens, 3),
        first_merges=[
            MergeOut(
                rank=rank,
                left=_piece(tok, a),
                right=_piece(tok, b),
                merged=_piece(tok, BYTES + rank),
            )
            for rank, (a, b) in enumerate(tok.merges[:24])
        ],
        longest=[_piece(tok, i) for i in longest],
        example=tokenize_result(tok, TOKENS_EXAMPLE),
    )


@cache
def learning() -> LmLearningStation:
    ref = reference()
    t, s = ref.training, ref.training["settings"]
    return LmLearningStation(
        weights=t["weights"],
        settings=TrainingSettingsOut(
            steps=s["steps"],
            batch=s["batch"],
            context=ref.cfg.context,
            peak_lr=s["peak_lr"],
            final_lr=s["final_lr"],
            warmup=s["warmup"],
        ),
        curve=[CurvePointOut(**p) for p in t["curve"]],
        checkpoints=[
            CheckpointOut(
                step=c["step"],
                train_loss=round(c["train_loss"], 4),
                validation_loss=round(c["validation_loss"], 4),
                samples=[SampleOut(**x) for x in c["samples"]],
            )
            for c in t["checkpoints"]
        ],
        seconds=t["seconds"],
        tokens_seen=t["tokens_seen"],
        training_tokens=len(train_tokens()),
        uniform_loss=round(math.log(ref.cfg.vocab), 4),
        final_validation_loss=round(t["final_validation_loss"], 4),
    )


@cache
def engine() -> LmEngineStation:
    ref = reference()
    cfg = ref.cfg
    gen = generate(
        ref.params, cfg, ref.tok, ENGINE_PROMPT, ENGINE_TOKENS, ENGINE_TEMPERATURE, ENGINE_SEED
    )
    parts = []
    for key in PART_KEYS:
        shape, weights = _shape(cfg, key)
        parts.append(ArchitecturePart(key=key, title=part_title(key), shape=shape, weights=weights))
    return LmEngineStation(
        weights=ref.training["weights"],
        config=ModelConfigOut(
            vocab=cfg.vocab,
            context=cfg.context,
            width=cfg.width,
            layers=cfg.layers,
            heads=cfg.heads,
            hidden=cfg.hidden,
        ),
        parts=parts,
        example=to_engine_run(gen, ref.tok, ENGINE_TEMPERATURE, run_id=None),
    )


BUILDERS: dict[str, Callable[[], StationData]] = {
    "stories": stories,
    "tokens": tokens,
    "learning": learning,
    "engine": engine,
}


def station_data(slug: str) -> StationData | None:
    builder = BUILDERS.get(slug)
    return None if builder is None else builder()
