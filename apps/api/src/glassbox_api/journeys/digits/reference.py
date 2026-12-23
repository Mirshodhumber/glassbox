"""The reference network: trained once with the default settings and shipped with the code.

Station pages and the prediction endpoint use it, so they never wait on a training run, and a small
server can start in seconds. ``train_reference`` builds it with the same functions as a live run; a
test trains it again and fails if the shipped file no longer matches.
"""

import json
from dataclasses import asdict, dataclass
from functools import cache
from pathlib import Path
from typing import Any

import numpy as np

from glassbox_api.journeys.digits import dataset, model
from glassbox_api.journeys.digits.pipeline import DigitsParams, checkpoint_sizes

REFERENCE_PATH = Path(__file__).parent / "data" / "reference.npz"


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


def train_reference() -> Reference:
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


def save(ref: Reference, path: Path = REFERENCE_PATH) -> None:
    """Write the weights and measurements as arrays, and everything else as one JSON string."""
    result = ref.evaluation
    record = {
        "params": ref.params.model_dump(),
        "initial_accuracy": ref.initial_accuracy,
        "batches_per_epoch": ref.batches_per_epoch,
        "checkpoints": [
            {k: v for k, v in vars(c).items() if k != "filters"} for c in ref.checkpoints
        ],
        "evaluation": {
            "accuracy": result.accuracy,
            "loss": result.loss,
            "active_filters": result.active_filters,
        },
    }
    arrays: dict[str, Any] = {
        **asdict(ref.network),
        "initial_filters": ref.initial_filters,
        "checkpoint_filters": np.stack([c.filters for c in ref.checkpoints]),
        "confusion": result.confusion,
        "predictions": result.predictions,
        "confidences": result.confidences,
        "record": np.array(json.dumps(record)),
    }
    np.savez_compressed(path, **arrays)


@cache
def reference() -> Reference:
    with np.load(REFERENCE_PATH) as npz:
        arrays = {name: npz[name] for name in npz.files}
    record = json.loads(str(arrays["record"]))
    return Reference(
        DigitsParams(**record["params"]),
        arrays["initial_filters"],
        record["initial_accuracy"],
        model.Network(*(arrays[name] for name in ("conv_w", "conv_b", "dense_w", "dense_b"))),
        tuple(
            Checkpoint(**values, filters=filters)
            for values, filters in zip(
                record["checkpoints"], arrays["checkpoint_filters"], strict=True
            )
        ),
        model.Evaluation(
            **record["evaluation"],
            confusion=arrays["confusion"],
            predictions=arrays["predictions"],
            confidences=arrays["confidences"],
        ),
        record["batches_per_epoch"],
    )
