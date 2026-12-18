"""The reference network: trained once per process with the default settings.

Station pages and the prediction endpoint use it, so they never wait on a training run. It is built
by the same functions as a live run with default parameters, so the two always agree.
"""

from dataclasses import dataclass
from functools import cache

import numpy as np

from glassbox_api.journeys.digits import dataset, model
from glassbox_api.journeys.digits.pipeline import DigitsParams, checkpoint_sizes


@dataclass(frozen=True)
class Checkpoint:
    step: int
    epoch: int
    train_loss: float
    test_loss: float
    test_accuracy: float
    filters: model.Array  # (FILTERS, 3, 3), a copy taken at this checkpoint


@dataclass(frozen=True)
class Reference:
    params: DigitsParams
    initial_filters: model.Array
    initial_accuracy: float
    network: model.Network
    checkpoints: tuple[Checkpoint, ...]
    evaluation: model.Evaluation
    batches_per_epoch: int


@cache
def reference() -> Reference:
    params = DigitsParams()
    data = dataset.load()
    x_test = dataset.scale(data.x_test)
    trainer = model.Trainer(
        dataset.scale(data.x_train),
        data.y_train,
        x_test,
        data.y_test,
        params.learning_rate,
        params.seed,
    )
    initial = trainer.network.conv_w.copy()
    initial_accuracy = model.evaluate(trainer.network, x_test, data.y_test).accuracy
    checkpoints = []
    for _ in range(params.epochs):
        for size in checkpoint_sizes(trainer.batches_per_epoch):
            stats = trainer.run_batches(size)
            checkpoints.append(
                Checkpoint(
                    stats.step,
                    stats.epoch,
                    stats.train_loss,
                    stats.test_loss,
                    stats.test_accuracy,
                    trainer.network.conv_w.copy(),
                )
            )
    evaluation = model.evaluate(trainer.network, x_test, data.y_test)
    assert np.isfinite(evaluation.loss), "the default settings must train cleanly"
    return Reference(
        params,
        initial,
        initial_accuracy,
        trainer.network,
        tuple(checkpoints),
        evaluation,
        trainer.batches_per_epoch,
    )
