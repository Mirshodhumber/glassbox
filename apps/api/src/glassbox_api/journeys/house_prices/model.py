"""Linear regression trained by gradient descent, written out in numpy so every step is visible.

Features and prices are standardised (mean 0, spread 1) before training, which lets one learning
rate work for incomes (~4) and longitudes (~-120) alike. Predictions are converted back to dollars.
"""

from collections.abc import Callable
from dataclasses import dataclass

import numpy as np
from numpy.typing import NDArray

Array = NDArray[np.float64]


@dataclass(frozen=True)
class Scaler:
    mean: Array
    std: Array

    @classmethod
    def fit(cls, x: Array) -> "Scaler":
        std = x.std(axis=0)
        return cls(mean=x.mean(axis=0), std=np.where(std == 0, 1.0, std))

    def transform(self, x: Array) -> Array:
        return (x - self.mean) / self.std


@dataclass(frozen=True)
class Explanation:
    """``baseline + sum(contributions) == price``: how far each feature moved the prediction."""

    price: float
    baseline: float
    contributions: dict[str, float]


@dataclass(frozen=True)
class LinearModel:
    features: tuple[str, ...]
    weights: Array  # one per feature, in standardised units
    bias: float
    scaler: Scaler
    y_mean: float
    y_std: float

    def predict(self, x: Array) -> Array:
        return (self.scaler.transform(x) @ self.weights + self.bias) * self.y_std + self.y_mean

    @property
    def baseline(self) -> float:
        """The prediction for a neighbourhood with every feature at its average."""
        return self.bias * self.y_std + self.y_mean

    def coefficients(self) -> dict[str, float]:
        """Dollars added per one unit of each feature, all else equal."""
        real = self.weights * self.y_std / self.scaler.std
        return {f: float(w) for f, w in zip(self.features, real, strict=True)}

    def explain(self, row: dict[str, float]) -> Explanation:
        values = np.array([row[f] for f in self.features], dtype=np.float64)
        scaled = (values - self.scaler.mean) / self.scaler.std
        parts = self.weights * scaled * self.y_std
        contributions = {f: float(p) for f, p in zip(self.features, parts, strict=True)}
        return Explanation(
            price=self.baseline + float(parts.sum()),
            baseline=self.baseline,
            contributions=contributions,
        )


@dataclass(frozen=True)
class EpochStats:
    epoch: int
    train_loss: float  # mean squared error on standardised prices
    val_loss: float


@dataclass(frozen=True)
class TrainResult:
    model: LinearModel
    history: list[EpochStats]


@dataclass(frozen=True)
class Scores:
    mae: float
    rmse: float
    r2: float


def train(
    x_train: Array,
    y_train: Array,
    x_val: Array,
    y_val: Array,
    features: tuple[str, ...],
    epochs: int,
    learning_rate: float,
    on_epoch: Callable[[EpochStats], None] | None = None,
) -> TrainResult:
    """Full-batch gradient descent on mean squared error; ``on_epoch`` sees every epoch's losses."""
    scaler = Scaler.fit(x_train)
    y_mean, y_std = float(y_train.mean()), float(y_train.std())
    xs, ys = scaler.transform(x_train), (y_train - y_mean) / y_std
    xv, yv = scaler.transform(x_val), (y_val - y_mean) / y_std

    weights = np.zeros(xs.shape[1])
    bias = 0.0
    history: list[EpochStats] = []
    for epoch in range(1, epochs + 1):
        error = xs @ weights + bias - ys
        weights = weights - learning_rate * 2 * (xs.T @ error) / len(error)
        bias -= learning_rate * 2 * float(error.mean())
        stats = EpochStats(
            epoch=epoch,
            train_loss=float(np.mean(error**2)),
            val_loss=float(np.mean((xv @ weights + bias - yv) ** 2)),
        )
        history.append(stats)
        if on_epoch is not None:
            on_epoch(stats)

    linear = LinearModel(features, weights, bias, scaler, y_mean, y_std)
    return TrainResult(model=linear, history=history)


def _scores(predicted: Array, actual: Array) -> Scores:
    error = predicted - actual
    total = float(np.sum((actual - actual.mean()) ** 2))
    return Scores(
        mae=float(np.mean(np.abs(error))),
        rmse=float(np.sqrt(np.mean(error**2))),
        r2=1 - float(np.sum(error**2)) / total,
    )


def evaluate(model: LinearModel, x: Array, y: Array) -> Scores:
    return _scores(model.predict(x), y)


def baseline_scores(y_train: Array, y_test: Array) -> Scores:
    """The score of always guessing the training set's average price: what 'no model' gets."""
    return _scores(np.full_like(y_test, float(y_train.mean())), y_test)
