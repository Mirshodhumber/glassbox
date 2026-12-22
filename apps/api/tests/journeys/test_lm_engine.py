import functools
from typing import NamedTuple

import numpy as np
import pytest

from glassbox_api.journeys.language_model.engine import (
    PART_KEYS,
    Writer,
    generate,
    multiply_adds,
)
from glassbox_api.journeys.language_model.model import (
    Adam,
    Config,
    Params,
    forward,
    init_params,
    loss_and_grads,
    softmax,
)
from glassbox_api.journeys.language_model.tokenizer import Tokenizer, train_tokenizer

TEXTS = ["the cat sat on the mat. the dog ran to the cat."] * 30


class LM(NamedTuple):
    params: Params
    cfg: Config
    tok: Tokenizer


@functools.cache
def lm() -> LM:
    tok = train_tokenizer(TEXTS, vocab_size=300)
    cfg = Config(vocab=300, context=32, width=16, layers=2, heads=4, hidden=32)
    return LM(init_params(cfg, seed=3), cfg, tok)


@functools.cache
def memorised() -> LM:
    tok = train_tokenizer(["the cat sat."] * 20, vocab_size=270)
    cfg = Config(vocab=270, context=16, width=16, layers=2, heads=2, hidden=32)
    params = init_params(cfg, seed=4)
    opt = Adam(params, lr=1e-2)
    ids = np.array([[*tok.encode("the cat sat."), tok.end_id]])
    for _ in range(300):
        opt.step(loss_and_grads(params, cfg, ids)[1], lr=1e-2)
    return LM(params, cfg, tok)


def test_cached_engine_matches_the_plain_forward_pass() -> None:
    m = lm()
    gen = generate(*m, "the cat", max_new_tokens=3, temperature=0, seed=0)
    ids = gen.prompt + [s.picked.id for s in gen.steps]
    logits, _ = forward(m.params, m.cfg, np.array([ids[:-1]]))
    probs = softmax(logits[0, -1].astype(np.float64))
    assert gen.steps[-1].top[0].probability == pytest.approx(probs.max(), abs=1e-5)
    assert gen.steps[-1].top[0].score == pytest.approx(float(logits[0, -1].max()), abs=1e-4)


def test_probabilities_sum_to_one_and_parts_add_up() -> None:
    m = lm()
    step = generate(*m, "the", 1, 1.0, seed=1).steps[0]
    assert len(step.top) == 10
    assert sum(c.probability for c in step.top) <= 1.0 + 1e-6
    assert [p.key for p in step.parts] == PART_KEYS
    assert step.multiply_adds == sum(p.multiply_adds for p in step.parts)
    heads = [p.heads for p in step.parts if p.heads is not None]
    assert len(heads) == 2 and all(np.allclose(h.sum(axis=1), 1) for h in heads)
    ff = [p for p in step.parts if p.key.endswith("feed_forward")]
    assert all(p.neurons is not None and p.neurons.shape == (32,) for p in ff)


def test_each_vector_is_what_its_part_computes() -> None:
    m = lm()
    step = generate(*m, "the cat", 1, 0, seed=0).steps[0]
    by = {p.key: p for p in step.parts}
    embed = by["embed"]
    assert np.allclose(embed.vector, embed.extra["token"] + embed.extra["position"])
    stream = embed.vector
    for n in (1, 2):
        assert np.allclose(by[f"l{n}.add1"].vector, stream + by[f"l{n}.attention"].vector)
        stream = by[f"l{n}.add1"].vector
        assert np.allclose(by[f"l{n}.add2"].vector, stream + by[f"l{n}.feed_forward"].vector)
        stream = by[f"l{n}.add2"].vector
    assert by["scores"].vector is None and by["pick"].vector is None


def test_multiply_adds_follow_the_shapes() -> None:
    cfg = Config()
    assert multiply_adds(cfg, "embed", 5) == 64
    assert multiply_adds(cfg, "l1.attention", 5) == 4 * 64 * 64 + 2 * 5 * 64
    assert multiply_adds(cfg, "l2.feed_forward", 5) == 2 * 64 * 256
    assert multiply_adds(cfg, "scores", 5) == 64 * 1024


def test_temperature_zero_is_greedy_and_seed_repeats() -> None:
    m = lm()
    g = generate(*m, "the", 5, 0, seed=None)
    assert all(s.draw is None and s.picked.id == s.top[0].id for s in g.steps)
    a = generate(*m, "the", 5, 1.2, seed=7).steps
    b = generate(*m, "the", 5, 1.2, seed=7).steps
    assert [(s.picked.id, s.draw) for s in a] == [(s.picked.id, s.draw) for s in b]
    assert all(s.draw is not None and 0 <= s.draw < 1 for s in a)


def test_long_prompt_keeps_its_end_and_any_text_runs() -> None:
    m = lm()
    g = generate(*m, "the cat sat " * 40, max_new_tokens=10, temperature=0, seed=0)
    assert g.truncated and len(g.prompt) + len(g.steps) <= m.cfg.context
    assert g.prompt[-3:] == m.tok.encode(" cat sat ")[-3:]
    assert not generate(*m, "the cat", 2, 0, seed=0).truncated
    assert generate(*m, "\U0001f44b \u00e9\n", 2, 0, seed=0).steps


def test_stops_at_end_of_story() -> None:
    m = memorised()
    g = generate(*m, "the cat sat", 10, 0, seed=0)
    assert g.stopped == "end_of_story"
    assert g.steps[-1].picked.id == m.tok.end_id and len(g.steps) < 10
    assert generate(*lm(), "the", 3, 0, seed=0).stopped in ("length", "end_of_story")


def test_prefill_counts_the_prompt_tokens_before_the_last() -> None:
    m = lm()
    g = generate(*m, "the cat", 1, 0, seed=0)
    per_token = [
        sum(multiply_adds(m.cfg, k, pos + 1) for k in PART_KEYS[:-3])
        for pos in range(len(g.prompt) - 1)
    ]
    assert len(g.prompt) > 1 and g.prefill_multiply_adds == sum(per_token)


def test_writer_hands_out_one_step_at_a_time() -> None:
    m = lm()
    w = Writer(*m, "the cat", 3, 0, seed=0)
    assert w.read_prompt() == w.prefill_multiply_adds > 0
    steps = [w.next_step(), w.next_step(), w.next_step()]
    assert all(s is not None for s in steps) and w.next_step() is None
    assert [s.picked.id for s in w.result().steps] == [s.picked.id for s in steps if s]
    assert w.result().compute_ms > 0
