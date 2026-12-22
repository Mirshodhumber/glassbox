"""The digits network ships trained. Training it again must give the same network."""

import numpy as np
import pytest

from glassbox_api.journeys.digits.reference import reference, train_reference


def test_the_shipped_network_is_what_the_training_code_produces() -> None:
    shipped, trained = reference(), train_reference()
    assert shipped.params == trained.params
    assert shipped.batches_per_epoch == trained.batches_per_epoch
    assert np.array_equal(shipped.initial_filters, trained.initial_filters)
    assert shipped.initial_accuracy == pytest.approx(trained.initial_accuracy, abs=0.002)
    # Different processors round differently, and training amplifies that a little.
    assert [c.step for c in shipped.checkpoints] == [c.step for c in trained.checkpoints]
    for a, b in zip(shipped.checkpoints, trained.checkpoints, strict=True):
        assert a.test_accuracy == pytest.approx(b.test_accuracy, abs=0.01)
        assert a.train_loss == pytest.approx(b.train_loss, abs=0.01)
        np.testing.assert_allclose(a.filters, b.filters, atol=0.02)
    assert shipped.evaluation.accuracy == pytest.approx(trained.evaluation.accuracy, abs=0.01)
    assert int(shipped.evaluation.confusion.sum()) == 1000
