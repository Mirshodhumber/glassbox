import itertools

import numpy as np
import pytest

from glassbox_api.journeys.house_prices import dataset, model
from glassbox_api.journeys.house_prices.dataset import FEATURES, TARGET


@pytest.fixture(scope="module")
def data() -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    table = dataset.engineer(dataset.clean(dataset.load_raw()).table)
    x, y = dataset.matrix(table, FEATURES), table[TARGET]
    train, test = dataset.split(len(y), 0.2, seed=42)
    return x[train], y[train], x[test], y[test]


@pytest.fixture(scope="module")
def trained(data: tuple[np.ndarray, ...]) -> model.TrainResult:
    x_train, y_train, x_test, y_test = data
    return model.train(x_train, y_train, x_test, y_test, FEATURES, epochs=150, learning_rate=0.1)


def test_loss_falls_during_training(trained: model.TrainResult) -> None:
    history = trained.history
    assert len(history) == 150
    assert [h.epoch for h in history] == list(range(1, 151))
    assert history[-1].train_loss < history[0].train_loss / 2
    assert history[-1].val_loss < history[0].val_loss / 2


def test_model_explains_most_of_the_variation_and_beats_the_mean(
    data: tuple[np.ndarray, ...], trained: model.TrainResult
) -> None:
    _, y_train, x_test, y_test = data
    scores = model.evaluate(trained.model, x_test, y_test)
    baseline = model.baseline_scores(y_train, y_test)
    assert scores.r2 > 0.58  # a straight-line model; Phase 3 compares a non-linear one
    assert scores.mae < baseline.mae * 0.7
    assert scores.rmse >= scores.mae
    assert baseline.r2 == pytest.approx(0, abs=0.01)


def test_contributions_add_up_to_the_price(trained: model.TrainResult) -> None:
    row = {
        "median_income": 4.0,
        "house_age": 25.0,
        "rooms_per_household": 5.2,
        "bedrooms_per_room": 0.2,
        "people_per_household": 2.8,
        "latitude": 34.05,
        "longitude": -118.25,
    }
    explanation = trained.model.explain(row)
    assert set(explanation.contributions) == set(FEATURES)
    total = explanation.baseline + sum(explanation.contributions.values())
    assert total == pytest.approx(explanation.price, abs=0.01)
    predicted = trained.model.predict(np.array([[row[f] for f in FEATURES]]))[0]
    assert explanation.price == pytest.approx(predicted, abs=0.01)


def test_higher_income_means_higher_price(trained: model.TrainResult) -> None:
    assert trained.model.coefficients()["median_income"] > 0


def test_on_epoch_called_once_per_epoch(data: tuple[np.ndarray, ...]) -> None:
    x_train, y_train, x_test, y_test = data
    seen: list[int] = []
    model.train(
        x_train, y_train, x_test, y_test, FEATURES, 5, 0.1, on_epoch=lambda s: seen.append(s.epoch)
    )
    assert seen == [1, 2, 3, 4, 5]


def test_both_losses_measure_the_same_weights(data: tuple[np.ndarray, ...]) -> None:
    x_train, y_train, x_test, y_test = data
    optimiser = model.GradientDescent(x_train, y_train, x_test, y_test, FEATURES, 0.1)
    stats = optimiser.step()
    after = optimiser.model()
    ys = (y_train - after.y_mean) / after.y_std
    predicted = after.scaler.transform(x_train) @ after.weights + after.bias
    expected = float(np.mean((predicted - ys) ** 2))
    assert stats.train_loss == pytest.approx(expected)


def test_training_loss_never_rises(trained: model.TrainResult) -> None:
    losses = [h.train_loss for h in trained.history]
    assert all(b <= a + 1e-12 for a, b in itertools.pairwise(losses))
    assert losses[-1] < 0.45  # 1.0 is the error of always guessing the average


def test_snapshots_hold_the_model_after_every_epoch(trained: model.TrainResult) -> None:
    assert len(trained.snapshots) == len(trained.history) == 150
    assert np.array_equal(trained.snapshots[-1].weights, trained.model.weights)
    assert trained.snapshots[-1].bias == trained.model.bias
    assert not np.array_equal(trained.snapshots[0].weights, trained.snapshots[-1].weights)


@pytest.mark.parametrize(
    ("train_loss", "val_loss", "diverged"),
    [(0.4, 0.4, False), (2e3, 1.0, True), (1.0, float("inf"), True), (float("nan"), 1.0, True)],
)
def test_divergence_means_a_loss_that_blew_up(
    train_loss: float, val_loss: float, diverged: bool
) -> None:
    assert model.EpochStats(1, train_loss, val_loss).diverged is diverged
