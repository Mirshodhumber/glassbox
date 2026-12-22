"""The data behind each station of Journey 2, computed from the sample and the reference network."""

from collections.abc import Callable
from functools import cache

import numpy as np

from glassbox_api.journeys.digit_models import (
    DigitImage,
    DigitsDataStation,
    DigitsEvaluateStation,
    DigitsNetworkStation,
    DigitsPredictStation,
    DigitsPrepareStation,
    DigitsTrainStation,
    Layer,
    Mistake,
    TrainCheckpoint,
)
from glassbox_api.journeys.digits import dataset, model
from glassbox_api.journeys.digits.pipeline import example_index, layers
from glassbox_api.journeys.digits.predict import encode
from glassbox_api.journeys.digits.reference import reference
from glassbox_api.journeys.models import Histogram, StationSummary
from glassbox_api.journeys.station_data import StationData

SAMPLES_PER_DIGIT = 8
MISTAKES = 24

STATIONS = (
    StationSummary(
        slug="data",
        order=1,
        title="The digits",
        summary="7,000 handwritten digits, each a 28x28 grid of ink levels. This is all the "
        "network will ever see.",
    ),
    StationSummary(
        slug="prepare",
        order=2,
        title="Pixels",
        summary="Scale the ink to 0-1, look at the average of each digit, and find the pixels "
        "that carry the information.",
    ),
    StationSummary(
        slug="network",
        order=3,
        title="The network",
        summary="Eight small filters slide over the image, the strongest responses are kept, and "
        "ten scores come out.",
    ),
    StationSummary(
        slug="train",
        order=4,
        title="Learning",
        summary="Batch by batch, backpropagation nudges every weight. Watch the filters turn into "
        "stroke detectors.",
    ),
    StationSummary(
        slug="evaluate",
        order=5,
        title="Testing",
        summary="1,000 digits it has never seen: what it gets right, what it mixes up, and why.",
    ),
    StationSummary(
        slug="predict",
        order=6,
        title="Your digit",
        summary="Draw one yourself and watch it travel through every layer to a prediction.",
    ),
)

LAYER_NOTES = {
    "input": "The drawing: 784 ink levels between 0 and 1.",
    "conv 3x3": "8 filters of 3x3 weights slide over every position, each looking for one pattern.",
    "relu": "Negative responses become zero: a filter either found its pattern here or it didn't.",
    "max-pool 2x2": "Keep the strongest response in each 2x2 square: smaller maps, same findings.",
    "dense": "Each of the 1,352 numbers votes for each digit with its own weight.",
    "softmax": "The ten votes become probabilities that add up to 1.",
}


def _image(pixels: np.ndarray, label: int) -> DigitImage:
    return DigitImage(label=label, pixels=encode(pixels))


def _filters(weights: np.ndarray) -> list[list[float]]:
    return [[round(float(v), 4) for v in f.reshape(-1)] for f in weights]


@cache
def _data() -> DigitsDataStation:
    data = dataset.load()
    samples = [
        _image(data.x_train[i], d)
        for d in range(10)
        for i in np.flatnonzero(data.y_train == d)[:SAMPLES_PER_DIGIT]
    ]
    inked = data.x_train[data.x_train > 0]
    counts, edges = np.histogram(inked, bins=16, range=(0, 256))
    example = example_index(data.y_test)
    return DigitsDataStation(
        train_images=len(data.y_train),
        test_images=len(data.y_test),
        per_digit=[int(c) for c in np.bincount(data.y_train, minlength=10)],
        samples=samples,
        example=_image(data.x_test[example], int(data.y_test[example])),
        ink_histogram=Histogram(edges=[float(e) for e in edges], counts=[int(c) for c in counts]),
        blank_fraction=round(float(np.mean(data.x_train == 0)), 4),
    )


@cache
def _prepare() -> DigitsPrepareStation:
    data = dataset.load()
    scaled = dataset.scale(data.x_train)
    means = [scaled[data.y_train == d].mean(axis=0) for d in range(10)]
    spread = scaled.std(axis=0)
    example = example_index(data.y_test)
    return DigitsPrepareStation(
        example=_image(data.x_test[example], int(data.y_test[example])),
        mean_digits=[encode(m, float(m.max()) or 1.0) for m in means],
        pixel_spread=encode(spread, float(spread.max())),
        unused_pixels=int(np.sum(data.x_train.max(axis=0) == 0)),
        train_per_digit=[int(c) for c in np.bincount(data.y_train, minlength=10)],
        test_per_digit=[int(c) for c in np.bincount(data.y_test, minlength=10)],
    )


@cache
def _network() -> DigitsNetworkStation:
    ref = reference()
    data = dataset.load()
    index = example_index(data.y_test)
    acts = model.forward(ref.network, dataset.scale(data.x_test[index : index + 1]))
    conv, pooled = acts.conv[0], acts.pooled[0]
    top = float(conv.max()) or 1.0
    table = [
        Layer(
            name=layer.name,
            shape=list(layer.shape),
            parameters=layer.parameters,
            description=LAYER_NOTES[layer.name],
        )
        for layer in layers(ref.network)
    ]
    probabilities = acts.probabilities[0]
    return DigitsNetworkStation(
        layers=table,
        parameters=model.parameter_count(ref.network),
        example=_image(data.x_test[index], int(data.y_test[index])),
        filters=_filters(ref.network.conv_w),
        feature_maps=[encode(conv[:, :, f], top) for f in range(model.FILTERS)],
        pooled_maps=[encode(pooled[:, :, f], top) for f in range(model.FILTERS)],
        feature_max=round(top, 4),
        probabilities=[round(float(p), 4) for p in probabilities],
        predicted=int(probabilities.argmax()),
    )


@cache
def _train() -> DigitsTrainStation:
    ref = reference()
    return DigitsTrainStation(
        epochs=ref.params.epochs,
        learning_rate=ref.params.learning_rate,
        batch_size=model.BATCH,
        batches_per_epoch=ref.batches_per_epoch,
        initial_filters=_filters(ref.initial_filters),
        initial_accuracy=round(ref.initial_accuracy, 4),
        checkpoints=[
            TrainCheckpoint(
                step=c.step,
                epoch=c.epoch,
                train_loss=round(c.train_loss, 5),
                test_loss=round(c.test_loss, 5),
                accuracy=round(c.test_accuracy, 4),
                filters=_filters(c.filters),
            )
            for c in ref.checkpoints
        ],
    )


@cache
def _evaluate() -> DigitsEvaluateStation:
    ref = reference()
    data = dataset.load()
    result = ref.evaluation
    wrong = np.flatnonzero(result.predictions != data.y_test)
    surest = wrong[np.argsort(-result.confidences[wrong])][:MISTAKES]
    return DigitsEvaluateStation(
        accuracy=round(result.accuracy, 4),
        baseline_accuracy=0.1,
        test_loss=round(result.loss, 5),
        confusion=result.confusion.tolist(),
        per_digit=[
            round(float(result.confusion[d, d] / result.confusion[d].sum()), 4) for d in range(10)
        ],
        mistakes=[
            Mistake(
                image=_image(data.x_test[i], int(data.y_test[i])),
                predicted=int(result.predictions[i]),
                confidence=round(float(result.confidences[i]), 4),
            )
            for i in surest
        ],
    )


@cache
def _predict() -> DigitsPredictStation:
    data = dataset.load()
    return DigitsPredictStation(
        examples=[
            _image(data.x_test[int(np.flatnonzero(data.y_test == d)[1])], d) for d in range(10)
        ]
    )


BUILDERS: dict[str, Callable[[], StationData]] = {
    "data": _data,
    "prepare": _prepare,
    "network": _network,
    "train": _train,
    "evaluate": _evaluate,
    "predict": _predict,
}


def station_data(slug: str) -> StationData | None:
    builder = BUILDERS.get(slug)
    return None if builder is None else builder()
