"""The live, traced training run for Journey 2: every stage becomes a span you can inspect.

Training happens in a worker thread, a stretch of batches at a time, so the server keeps answering
other requests (and streaming this run) while the network learns. ``pace_ms`` pauses between
checkpoints: slow motion for watching, never invented data.
"""

import asyncio
import math
from dataclasses import dataclass

import numpy as np
from pydantic import BaseModel, ConfigDict, Field, JsonValue

from glassbox_api.journeys.digits import dataset, model
from glassbox_api.tracing import RunHandle, SpanType

CHECKPOINTS_PER_EPOCH = 4
EXAMPLE_DIGIT = 7
STUCK_MESSAGE = (
    "Every filter has switched off: one step was so big that all eight filters now answer zero "
    "everywhere, so nothing flows back to fix them and the network can only guess."
)


class DigitsParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    epochs: int = Field(3, ge=1, le=10, description="Passes over the 6,000 training images.")
    learning_rate: float = Field(0.3, ge=0.001, le=2.0, description="Step size per batch.")
    seed: int = Field(42, ge=0, le=2**31 - 1, description="Starting weights and batch order.")
    pace_ms: int = Field(0, ge=0, le=500, description="Pause after each checkpoint.")


def checkpoint_sizes(batches_per_epoch: int) -> list[int]:
    """How many batches to run between checkpoints, so each epoch has the same number of them."""
    return [
        len(part) for part in np.array_split(np.arange(batches_per_epoch), CHECKPOINTS_PER_EPOCH)
    ]


def filters_as_lists(net: model.Network) -> list[JsonValue]:
    return [[round(float(v), 3) for v in f.reshape(-1)] for f in net.conv_w]


@dataclass(frozen=True)
class LayerInfo:
    name: str
    shape: tuple[int, ...]
    parameters: int


def layers(net: model.Network) -> list[LayerInfo]:
    conv, pooled, f = model.CONV, model.POOLED, model.FILTERS
    return [
        LayerInfo("input", (model.SIZE, model.SIZE, 1), 0),
        LayerInfo("conv 3x3", (conv, conv, f), int(net.conv_w.size + net.conv_b.size)),
        LayerInfo("relu", (conv, conv, f), 0),
        LayerInfo("max-pool 2x2", (pooled, pooled, f), 0),
        LayerInfo("dense", (model.CLASSES,), int(net.dense_w.size + net.dense_b.size)),
        LayerInfo("softmax", (model.CLASSES,), 0),
    ]


def layer_table(net: model.Network) -> list[JsonValue]:
    return [
        {"name": layer.name, "shape": list(layer.shape), "parameters": layer.parameters}
        for layer in layers(net)
    ]


def example_index(labels: dataset.Labels) -> int:
    return int(np.flatnonzero(labels == EXAMPLE_DIGIT)[0])


async def run_digits(run: RunHandle, params: DigitsParams) -> dict[str, JsonValue]:
    async with run.span("load_data", SpanType.DATA, input={"source": "MNIST"}) as step:
        data = dataset.load()
        step.set_attribute("train_images", len(data.y_train))
        step.set_attribute("test_images", len(data.y_test))
        image_size: list[JsonValue] = [dataset.SIZE, dataset.SIZE]
        step.set_attribute("image_size", image_size)
        per_digit: list[JsonValue] = [int(c) for c in np.bincount(data.y_train, minlength=10)]
        step.set_attribute("per_digit", per_digit)
        step.set_output(
            "6,000 training and 1,000 test images of 28x28 pixels, 0 (paper) to 255 (ink)"
        )

    async with run.span("scale_pixels", SpanType.DATA, input={"range": [0, 255]}) as step:
        x_train, x_test = dataset.scale(data.x_train), dataset.scale(data.x_test)
        step.set_attribute("range", [0, 1])
        step.set_attribute("mean_ink", round(float(x_train.mean()), 4))

    async with run.span("build_network", SpanType.TRAIN, input={"seed": params.seed}) as step:
        trainer = model.Trainer(
            x_train, data.y_train, x_test, data.y_test, params.learning_rate, params.seed
        )
        step.set_attribute("layers", layer_table(trainer.network))
        step.set_attribute("parameters", model.parameter_count(trainer.network))
        step.set_attribute("filters", filters_as_lists(trainer.network))
        step.set_attribute("batch_size", model.BATCH)
        step.set_attribute("batches_per_epoch", trainer.batches_per_epoch)

    sizes = checkpoint_sizes(trainer.batches_per_epoch)
    stats: model.EpochStats | None = None
    async with run.span("train", SpanType.TRAIN, input=params.model_dump()) as step:
        for _ in range(params.epochs):
            for size in sizes:
                stats = await asyncio.to_thread(trainer.run_batches, size)
                if stats.diverged:
                    break
                for name, value in (
                    ("train_loss", stats.train_loss),
                    ("val_loss", stats.test_loss),
                    ("train_accuracy", stats.train_accuracy),
                    ("val_accuracy", stats.test_accuracy),
                ):
                    run.record_metric(name, stats.step, value)
                async with run.span(f"step {stats.step}", SpanType.TRAIN) as checkpoint:
                    checkpoint.set_attribute("epoch", stats.epoch)
                    checkpoint.set_attribute("step", stats.step)
                    checkpoint.set_attribute("train_loss", round(stats.train_loss, 5))
                    checkpoint.set_attribute("val_loss", round(stats.test_loss, 5))
                    checkpoint.set_attribute("accuracy", round(stats.test_accuracy, 4))
                    checkpoint.set_attribute("active_filters", stats.active_filters)
                    checkpoint.set_attribute("filters", filters_as_lists(trainer.network))
                await asyncio.sleep(params.pace_ms / 1000)
            if stats is not None and stats.diverged:
                break
        assert stats is not None
        step.set_attribute("diverged", stats.diverged)
        step.set_attribute("epochs_completed", stats.epoch)
        if stats.diverged:
            step.set_output(
                f"Stopped in epoch {stats.epoch}: the learning rate {params.learning_rate} "
                "overshoots, so each step makes the network more wrong, not less."
            )
        else:
            stuck = stats.active_filters == 0
            step.set_attribute("stuck", stuck)
            step.set_attribute("final_accuracy", round(stats.test_accuracy, 4))
            if stuck:
                step.set_output(STUCK_MESSAGE)
    if stats.diverged:
        return {"diverged": True, "epochs_completed": stats.epoch}

    async with run.span("evaluate", SpanType.EVAL, input={"images": len(data.y_test)}) as step:
        result = await asyncio.to_thread(model.evaluate, trainer.network, x_test, data.y_test)
        off_diagonal = result.confusion - np.diag(np.diag(result.confusion))
        true_digit, read_as = np.unravel_index(int(off_diagonal.argmax()), off_diagonal.shape)
        step.set_attribute("accuracy", round(result.accuracy, 4))
        step.set_attribute("baseline_accuracy", 0.1)
        step.set_attribute("test_loss", round(result.loss, 5))
        step.set_attribute(
            "per_digit",
            [
                round(float(result.confusion[d, d] / result.confusion[d].sum()), 4)
                for d in range(10)
            ],
        )
        step.set_attribute("most_confused", f"{true_digit} read as {read_as}")
        step.set_attribute("confusion", result.confusion.tolist())

    index = example_index(data.y_test)
    async with run.span(
        "predict_example",
        SpanType.PREDICT,
        input={"test_image": index, "true_digit": EXAMPLE_DIGIT},
    ) as step:
        acts = model.forward(trainer.network, x_test[index : index + 1])
        probabilities = acts.probabilities[0]
        predicted = int(probabilities.argmax())
        step.set_attribute("predicted", predicted)
        step.set_attribute("confidence", round(float(probabilities.max()), 4))
        step.set_attribute("probabilities", [round(float(p), 4) for p in probabilities])
        step.set_output({"digit": predicted})

    return {
        "accuracy": round(result.accuracy, 4),
        "test_loss": round(result.loss, 5) if math.isfinite(result.loss) else None,
        "baseline_accuracy": 0.1,
        "stuck": stats.active_filters == 0,
        "active_filters": stats.active_filters,
        "train_images": len(data.y_train),
    }
