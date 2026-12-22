import numpy as np
import pytest

from glassbox_api.journeys.digits import dataset, model


def _tiny_batch(n: int = 4, seed: int = 0) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    return rng.random((n, 28, 28), dtype=np.float32), rng.integers(0, 10, n)


def test_forward_shapes() -> None:
    net = model.init_network(seed=1)
    x, _ = _tiny_batch()
    acts = model.forward(net, x)
    assert acts.conv.shape == (4, 26, 26, model.FILTERS)
    assert acts.pooled.shape == (4, 13, 13, model.FILTERS)
    assert acts.probabilities.shape == (4, 10)
    np.testing.assert_allclose(acts.probabilities.sum(axis=1), 1.0, rtol=1e-5)


def test_parameter_count() -> None:
    net = model.init_network(seed=1)
    # 8 filters of 3x3 plus 8 biases; 8*13*13 inputs to 10 outputs plus 10 biases.
    assert model.parameter_count(net) == 8 * 9 + 8 + 8 * 13 * 13 * 10 + 10


@pytest.mark.parametrize("name", ["conv_w", "conv_b", "dense_w", "dense_b"])
def test_gradients_match_numerical(name: str) -> None:
    net = model.init_network(seed=2)
    x, y = _tiny_batch(seed=3)
    x64 = x.astype(np.float64)
    net = model.Network(**{k: v.astype(np.float64) for k, v in vars(net).items()})
    _, _, grads = model.loss_and_grads(net, x64, y)
    param = getattr(net, name)
    analytic = getattr(grads, name)
    rng = np.random.default_rng(4)
    for flat in rng.choice(param.size, size=min(6, param.size), replace=False):
        idx = np.unravel_index(flat, param.shape)
        old = param[idx]
        param[idx] = old + 1e-5
        plus = model.loss_and_grads(net, x64, y)[0]
        param[idx] = old - 1e-5
        minus = model.loss_and_grads(net, x64, y)[0]
        param[idx] = old
        numerical = (plus - minus) / 2e-5
        assert analytic[idx] == pytest.approx(numerical, rel=1e-3, abs=1e-7)


def test_one_epoch_learns_to_read_digits() -> None:
    data = dataset.load()
    trainer = model.Trainer(
        dataset.scale(data.x_train),
        data.y_train,
        dataset.scale(data.x_test),
        data.y_test,
        learning_rate=0.05,
        seed=7,
    )
    stats = trainer.run_batches(trainer.batches_per_epoch)
    assert stats.epoch == 1
    assert not stats.diverged
    assert stats.test_accuracy >= 0.85
    assert stats.test_loss < 0.6


def test_huge_learning_rate_is_reported_as_diverged() -> None:
    data = dataset.load()
    trainer = model.Trainer(
        dataset.scale(data.x_train[:600]),
        data.y_train[:600],
        dataset.scale(data.x_test[:100]),
        data.y_test[:100],
        learning_rate=1000.0,
        seed=7,
    )
    stats = trainer.run_batches(trainer.batches_per_epoch)
    assert stats.diverged
    assert np.isfinite([stats.train_loss, stats.test_loss]).all() or stats.diverged


def test_evaluate_counts_every_test_image_once() -> None:
    data = dataset.load()
    net = model.init_network(seed=1)
    result = model.evaluate(net, dataset.scale(data.x_test), data.y_test)
    assert result.confusion.shape == (10, 10)
    assert int(result.confusion.sum()) == 1000
    assert result.confusion.sum(axis=1).tolist() == [100] * 10
    assert 0.0 <= result.accuracy <= 1.0


def test_too_big_a_step_switches_every_filter_off() -> None:
    data = dataset.load()
    trainer = model.Trainer(
        dataset.scale(data.x_train),
        data.y_train,
        dataset.scale(data.x_test),
        data.y_test,
        learning_rate=1.0,
        seed=42,
    )
    stats = trainer.run_batches(trainer.batches_per_epoch)
    assert not stats.diverged
    assert stats.active_filters == 0
    assert stats.test_accuracy == pytest.approx(0.1)


def test_a_healthy_run_keeps_its_filters() -> None:
    data = dataset.load()
    trainer = model.Trainer(
        dataset.scale(data.x_train),
        data.y_train,
        dataset.scale(data.x_test),
        data.y_test,
        learning_rate=0.3,
        seed=42,
    )
    assert trainer.run_batches(60).active_filters == model.FILTERS
