import functools
from pathlib import Path

import numpy as np
import pytest

from glassbox_api.journeys.language_model.artifacts import load, save
from glassbox_api.journeys.language_model.corpus import load_stories
from glassbox_api.journeys.language_model.model import Config
from glassbox_api.journeys.language_model.tokenizer import Tokenizer, train_tokenizer
from glassbox_api.journeys.language_model.train import (
    SAMPLE_PROMPTS,
    TrainResult,
    TrainSettings,
    eval_windows,
    greedy,
    learning_rate,
    train,
)

TINY_CFG = Config(vocab=300, context=32, width=16, layers=1, heads=2, hidden=32)
SHORT = TrainSettings(steps=60, batch=8, warmup=10, checkpoints=(0, 30), eval_windows=16)


@functools.cache
def setup() -> tuple[Tokenizer, np.ndarray, np.ndarray, TrainResult]:
    stories = load_stories()
    tok = train_tokenizer(stories.train[:300], vocab_size=300)
    train_ids = tok.encode_stories(stories.train[:300])
    val_ids = tok.encode_stories(stories.validation[:40])
    return tok, train_ids, val_ids, train(tok, train_ids, val_ids, TINY_CFG, SHORT)


def test_learning_rate_warms_up_then_decays() -> None:
    s = TrainSettings(steps=1000, warmup=100)
    assert learning_rate(0, s) < learning_rate(99, s)
    assert learning_rate(99, s) == pytest.approx(s.peak_lr, rel=0.02)
    assert learning_rate(999, s) == pytest.approx(s.final_lr, rel=0.02)


def test_eval_windows_are_fixed_and_fit_the_context() -> None:
    _, _, val_ids, _ = setup()
    a = eval_windows(val_ids, TINY_CFG, 16, seed=1)
    assert a.shape == (16, 33)
    assert np.array_equal(a, eval_windows(val_ids, TINY_CFG, 16, seed=1))


def test_short_run_lowers_validation_loss_and_records_checkpoints() -> None:
    _, _, _, result = setup()
    first, last = result.checkpoints[0], result.checkpoints[-1]
    assert [c.step for c in result.checkpoints] == [0, 30, 60]
    assert last.validation_loss < first.validation_loss
    assert all([s.prompt for s in c.samples] == list(SAMPLE_PROMPTS) for c in result.checkpoints)
    assert result.curve[-1].step == 60 and result.tokens_seen == 60 * 8 * 32


def test_greedy_continues_a_prompt() -> None:
    tok, _, _, result = setup()
    text = greedy(result.params, TINY_CFG, tok, "Once upon a time", 5)
    assert isinstance(text, str) and len(text) > 0


def test_artifacts_round_trip(tmp_path: Path) -> None:
    tok, _, _, result = setup()
    save(tmp_path, tok, result.params, TINY_CFG, result, "abc")
    back = load(tmp_path)
    assert back.tok.encode("the cat") == tok.encode("the cat")
    assert back.cfg == TINY_CFG
    assert all(np.array_equal(back.params[k], result.params[k]) for k in result.params)
    t = back.training
    assert t["checkpoints"][-1]["validation_loss"] == result.checkpoints[-1].validation_loss
    assert t["final_validation_loss"] == result.checkpoints[-1].validation_loss
    assert t["settings"]["steps"] == 60 and t["data_sha256"] == "abc"
