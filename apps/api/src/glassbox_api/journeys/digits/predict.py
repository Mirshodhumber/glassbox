"""Read one drawing with the reference network, and keep what each layer saw along the way."""

import base64
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt

from glassbox_api.journeys.digits import dataset, model
from glassbox_api.journeys.digits.prepare import prepare_drawing

BLANK_INK = 255 * 8  # less ink than about eight fully dark pixels is treated as a blank page


def encode(values: npt.NDArray[np.floating] | npt.NDArray[np.uint8], top: float = 255.0) -> str:
    """An image as base64 bytes, 0 to 255, scaled so that ``top`` is the brightest value."""
    scaled = np.clip(np.rint(np.asarray(values, np.float64) * (255.0 / top)), 0, 255)
    return base64.b64encode(scaled.astype(np.uint8).tobytes()).decode("ascii")


@dataclass(frozen=True)
class Reading:
    digit: int
    confidence: float
    probabilities: list[float]
    blank: bool
    prepared: str
    feature_maps: list[str]
    pooled_maps: list[str]
    feature_max: float


def read_drawing(net: model.Network, pixels: npt.NDArray[np.uint8]) -> Reading:
    prepared = prepare_drawing(pixels.reshape(dataset.SIZE, dataset.SIZE))
    acts = model.forward(net, dataset.scale(prepared[None]))
    probabilities = acts.probabilities[0]
    conv, pooled = acts.conv[0], acts.pooled[0]
    top = float(conv.max()) or 1.0  # one scale for all maps, so their brightness compares
    return Reading(
        digit=int(probabilities.argmax()),
        confidence=round(float(probabilities.max()), 4),
        probabilities=[round(float(p), 4) for p in probabilities],
        blank=int(pixels.astype(np.int64).sum()) < BLANK_INK,
        prepared=encode(prepared),
        feature_maps=[encode(conv[:, :, f], top) for f in range(model.FILTERS)],
        pooled_maps=[encode(pooled[:, :, f], top) for f in range(model.FILTERS)],
        feature_max=round(top, 4),
    )
