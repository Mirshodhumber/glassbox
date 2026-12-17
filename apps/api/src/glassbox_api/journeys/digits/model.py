"""A small convolutional network, written out in NumPy so every step can be read.

    28x28 pixels
      → 8 filters of 3x3, slid over the image          (convolution: 8 feature maps of 26x26)
      → negative responses set to zero                 (ReLU)
      → the strongest response in each 2x2 square      (max-pooling: 8 maps of 13x13)
      → 1,352 numbers, weighted into 10 scores         (dense layer)
      → scores turned into probabilities that sum to 1 (softmax)

It learns by mini-batch gradient descent on cross-entropy: for each batch of 32 images, measure how
wrong the probabilities are, work out how every weight contributed (backpropagation), and nudge each
weight the other way.
"""

import math
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt
from numpy.lib.stride_tricks import sliding_window_view

FILTERS = 8
KERNEL = 3
POOL = 2
CLASSES = 10
SIZE = 28
CONV = SIZE - KERNEL + 1  # 26
POOLED = CONV // POOL  # 13
BATCH = 32
EVAL_CHUNK = 500
DIVERGED_LOSS = 10.0  # Guessing scores ln(10) ≈ 2.3; far above that, the steps are overshooting.

Array = npt.NDArray[np.floating]
Labels = npt.NDArray[np.int64]


@dataclass
class Network:
    conv_w: Array  # (FILTERS, KERNEL, KERNEL)
    conv_b: Array  # (FILTERS,)
    dense_w: Array  # (POOLED * POOLED * FILTERS, CLASSES)
    dense_b: Array  # (CLASSES,)


@dataclass
class Activations:
    patches: Array  # (N, 26, 26, 9): the 3x3 neighbourhood around every position
    pre: Array  # (N, 26, 26, FILTERS): filter responses before ReLU
    conv: Array  # (N, 26, 26, FILTERS): feature maps after ReLU
    pooled: Array  # (N, 13, 13, FILTERS)
    logits: Array  # (N, CLASSES)
    probabilities: Array  # (N, CLASSES)


@dataclass(frozen=True)
class EpochStats:
    epoch: int
    step: int
    train_loss: float
    train_accuracy: float
    test_loss: float
    test_accuracy: float
    diverged: bool
    active_filters: int  # filters that respond (above zero) anywhere on any test image


@dataclass(frozen=True)
class Evaluation:
    accuracy: float
    loss: float
    confusion: npt.NDArray[np.int64]  # rows: true digit, columns: predicted digit
    predictions: Labels
    confidences: Array
    active_filters: int


def init_network(seed: int) -> Network:
    """Small random weights, scaled so signals neither vanish nor explode (He initialisation)."""
    rng = np.random.default_rng(seed)
    fan_in = POOLED * POOLED * FILTERS
    return Network(
        conv_w=(rng.standard_normal((FILTERS, KERNEL, KERNEL)) * math.sqrt(2 / KERNEL**2)).astype(
            np.float32
        ),
        conv_b=np.zeros(FILTERS, np.float32),
        dense_w=(rng.standard_normal((fan_in, CLASSES)) * math.sqrt(1 / fan_in)).astype(np.float32),
        dense_b=np.zeros(CLASSES, np.float32),
    )


def parameter_count(net: Network) -> int:
    return sum(p.size for p in vars(net).values())


def forward(net: Network, x: Array) -> Activations:
    n = x.shape[0]
    patches = sliding_window_view(x, (KERNEL, KERNEL), axis=(1, 2)).reshape(n, CONV, CONV, -1)
    pre = patches @ net.conv_w.reshape(FILTERS, -1).T + net.conv_b
    conv = np.maximum(pre, 0)
    pooled = conv.reshape(n, POOLED, POOL, POOLED, POOL, FILTERS).max(axis=(2, 4))
    logits = pooled.reshape(n, -1) @ net.dense_w + net.dense_b
    shifted = np.exp(logits - logits.max(axis=1, keepdims=True))
    return Activations(
        patches, pre, conv, pooled, logits, shifted / shifted.sum(axis=1, keepdims=True)
    )


def _cross_entropy(probabilities: Array, y: Labels) -> float:
    picked = probabilities[np.arange(len(y)), y]
    return float(-np.mean(np.log(np.maximum(picked, 1e-12))))


def loss_and_grads(net: Network, x: Array, y: Labels) -> tuple[float, float, Network]:
    """The batch's loss and accuracy, and how much each weight moved the loss (its gradient)."""
    n = x.shape[0]
    acts = forward(net, x)
    loss = _cross_entropy(acts.probabilities, y)
    accuracy = float(np.mean(acts.probabilities.argmax(axis=1) == y))

    d_logits = acts.probabilities.copy()
    d_logits[np.arange(n), y] -= 1
    d_logits /= n
    flat = acts.pooled.reshape(n, -1)
    d_dense_w = flat.T @ d_logits
    d_dense_b = d_logits.sum(axis=0)

    # Back through max-pooling: only the strongest position in each 2x2 square passed its value on.
    d_pooled = (d_logits @ net.dense_w.T).reshape(n, POOLED, POOLED, FILTERS)
    windows = acts.conv.reshape(n, POOLED, POOL, POOLED, POOL, FILTERS)
    winners = windows == acts.pooled[:, :, None, :, None, :]
    d_conv = (winners * d_pooled[:, :, None, :, None, :]).reshape(n, CONV, CONV, FILTERS)

    # Back through ReLU: positions that were switched off pass nothing back.
    d_pre = d_conv * (acts.pre > 0)
    d_conv_w = (acts.patches.reshape(-1, KERNEL * KERNEL).T @ d_pre.reshape(-1, FILTERS)).T
    grads = Network(
        conv_w=d_conv_w.reshape(FILTERS, KERNEL, KERNEL),
        conv_b=d_pre.sum(axis=(0, 1, 2)),
        dense_w=d_dense_w,
        dense_b=d_dense_b,
    )
    return loss, accuracy, grads


def evaluate(net: Network, x: Array, y: Labels) -> Evaluation:
    chunks = [forward(net, x[i : i + EVAL_CHUNK]) for i in range(0, len(x), EVAL_CHUNK)]
    probabilities = np.concatenate([acts.probabilities for acts in chunks])
    active = np.zeros(FILTERS, bool)
    for acts in chunks:
        active |= acts.conv.max(axis=(0, 1, 2)) > 0
    predictions = probabilities.argmax(axis=1)
    confusion = np.zeros((CLASSES, CLASSES), np.int64)
    np.add.at(confusion, (y, predictions), 1)
    return Evaluation(
        accuracy=float(np.mean(predictions == y)),
        loss=_cross_entropy(probabilities, y),
        confusion=confusion,
        predictions=predictions,
        confidences=probabilities.max(axis=1),
        active_filters=int(active.sum()),
    )


def _finite(net: Network) -> bool:
    return all(np.isfinite(p).all() for p in vars(net).values())


class Trainer:
    """Mini-batch gradient descent, one batch at a time, so a run can be watched as it learns."""

    def __init__(
        self,
        x_train: Array,
        y_train: Labels,
        x_test: Array,
        y_test: Labels,
        learning_rate: float,
        seed: int,
    ) -> None:
        self.x_train, self.y_train, self.x_test, self.y_test = x_train, y_train, x_test, y_test
        self.learning_rate = np.float32(learning_rate)
        self.network = init_network(seed)
        self.batches_per_epoch = math.ceil(len(y_train) / BATCH)
        self.step = 0
        self.diverged = False
        self._rng = np.random.default_rng(seed)
        self._order = self._rng.permutation(len(y_train))

    @property
    def epoch(self) -> int:
        return max(1, math.ceil(self.step / self.batches_per_epoch))

    def _next_batch(self) -> tuple[Array, Labels]:
        start = (self.step % self.batches_per_epoch) * BATCH
        if start == 0 and self.step > 0:
            self._order = self._rng.permutation(len(self.y_train))
        picks = self._order[start : start + BATCH]
        return self.x_train[picks], self.y_train[picks]

    def run_batches(self, count: int) -> EpochStats:
        """Train on ``count`` more batches (or until the steps overshoot), then measure."""
        losses, accuracies = [], []
        for _ in range(count):
            x, y = self._next_batch()
            loss, accuracy, grads = loss_and_grads(self.network, x, y)
            self.step += 1
            if not math.isfinite(loss) or loss > DIVERGED_LOSS:
                self.diverged = True
                break
            losses.append(loss)
            accuracies.append(accuracy)
            for name, grad in vars(grads).items():
                getattr(self.network, name)[...] -= self.learning_rate * grad
            if not _finite(self.network):
                self.diverged = True
                break
        if self.diverged:
            return EpochStats(
                self.epoch, self.step, math.nan, math.nan, math.nan, math.nan, True, 0
            )
        result = evaluate(self.network, self.x_test, self.y_test)
        return EpochStats(
            epoch=self.epoch,
            step=self.step,
            train_loss=float(np.mean(losses)),
            train_accuracy=float(np.mean(accuracies)),
            test_loss=result.loss,
            test_accuracy=result.accuracy,
            diverged=False,
            active_filters=result.active_filters,
        )
