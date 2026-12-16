"""Linear regression trained by gradient descent, written out in numpy so every step is visible.

Features and prices are standardised (mean 0, spread 1) before training, which lets one learning
rate work for incomes (~4) and longitudes (~-120) alike. Predictions are converted back to dollars.
"""

from collections.abc import Callable
from dataclasses import dataclass

import numpy as np
from numpy.typing import NDArray

Array = NDArray[np.float64]

DIVERGENCE_LOSS = 1e3  # standardised MSE; guessing the average scores 1.0, so this is a blow-up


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

    @property
    def diverged(self) -> bool:
        """True once the steps overshoot so far that the loss explodes instead of falling."""
        losses = (self.train_loss, self.val_loss)
        return not all(np.isfinite(loss) and loss <= DIVERGENCE_LOSS for loss in losses)


@dataclass(frozen=True)
class TrainResult:
    model: LinearModel
    history: list[EpochStats]
    snapshots: list[LinearModel]  # the model after each epoch, for replaying training


@dataclass(frozen=True)
class Scores:
    mae: float
    rmse: float
    r2: float


class GradientDescent:
    """Full-batch gradient descent on mean squared error, one ``step()`` per epoch.

    Stepping by hand lets a caller pause, record or stream between epochs; ``train`` just loops.
    """

    def __init__(
        self,
        x_train: Array,
        y_train: Array,
        x_val: Array,
        y_val: Array,
        features: tuple[str, ...],
        learning_rate: float,
    ) -> None:
        self.features = features
        self.learning_rate = learning_rate
        self.scaler = Scaler.fit(x_train)
        self.y_mean, self.y_std = float(y_train.mean()), float(y_train.std())
        self._xs = self.scaler.transform(x_train)
        self._ys = (y_train - self.y_mean) / self.y_std
        self._xv = self.scaler.transform(x_val)
        self._yv = (y_val - self.y_mean) / self.y_std
        self.weights = np.zeros(self._xs.shape[1])
        self.bias = 0.0
        self.epoch = 0

    def step(self) -> EpochStats:
        error = self._xs @ self.weights + self.bias - self._ys
        self.weights = self.weights - self.learning_rate * 2 * (self._xs.T @ error) / len(error)
        self.bias -= self.learning_rate * 2 * float(error.mean())
        self.epoch += 1
        # Both losses are measured after this epoch's update, on the same weights.
        return EpochStats(
            epoch=self.epoch,
            train_loss=float(np.mean((self._xs @ self.weights + self.bias - self._ys) ** 2)),
            val_loss=float(np.mean((self._xv @ self.weights + self.bias - self._yv) ** 2)),
        )

    def model(self) -> LinearModel:
        return LinearModel(
            self.features, self.weights.copy(), self.bias, self.scaler, self.y_mean, self.y_std
        )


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
    """Train for ``epochs`` epochs; ``on_epoch`` sees every epoch's losses."""
    optimiser = GradientDescent(x_train, y_train, x_val, y_val, features, learning_rate)
    history: list[EpochStats] = []
    snapshots: list[LinearModel] = []
    for _ in range(epochs):
        stats = optimiser.step()
        history.append(stats)
        snapshots.append(optimiser.model())
        if on_epoch is not None:
            on_epoch(stats)
    return TrainResult(model=optimiser.model(), history=history, snapshots=snapshots)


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
