import hashlib

import pytest

from glassbox_api.journeys.language_model.corpus import DATA_DIR, DATA_FILE
from glassbox_api.journeys.language_model.model import Config, count_weights
from glassbox_api.journeys.language_model.reference import reference, validation_tokens
from glassbox_api.journeys.language_model.train import eval_windows, validation_loss


def test_shipped_weights_reproduce_the_recorded_validation_loss() -> None:
    ref = reference()
    s = ref.training["settings"]
    windows = eval_windows(validation_tokens(), ref.cfg, s["eval_windows"], s["seed"])
    recorded = ref.training["final_validation_loss"]
    assert validation_loss(ref.params, ref.cfg, windows) == pytest.approx(recorded, abs=2e-3)


def test_shipped_model_is_the_designed_size_and_small() -> None:
    ref = reference()
    assert ref.cfg == Config()
    assert count_weights(ref.params) == ref.training["weights"] == 168_576
    assert (DATA_DIR / "weights.npz").stat().st_size < 2_000_000


def test_shipped_model_learned_from_this_sample() -> None:
    ref = reference()
    assert ref.training["data_sha256"] == hashlib.sha256(DATA_FILE.read_bytes()).hexdigest()
    assert ref.tok.vocab_size == 1024 and len(ref.tok.merges) == 767
    first, last = ref.training["checkpoints"][0], ref.training["checkpoints"][-1]
    assert last["validation_loss"] < first["validation_loss"] - 3
