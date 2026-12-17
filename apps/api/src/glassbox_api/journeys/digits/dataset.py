"""The digits: a balanced 7,000-image sample of MNIST, shipped with the code.

600 training and 100 test images of each digit, picked with a fixed seed from the original MNIST
training and test sets (LeCun, Cortes & Burges). Each image is 28x28 greyscale pixels, 0 (paper)
to 255 (ink).
"""

import functools
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import numpy.typing as npt

DATA_FILE = Path(__file__).parent / "data" / "mnist_subset.npz"
SIZE = 28
CLASSES = 10

Images = npt.NDArray[np.uint8]
Labels = npt.NDArray[np.int64]
Floats = npt.NDArray[np.float32]


@dataclass(frozen=True)
class Digits:
    x_train: Images
    y_train: Labels
    x_test: Images
    y_test: Labels


def _frozen[T: np.generic](array: npt.NDArray[T]) -> npt.NDArray[T]:
    array.flags.writeable = False
    return array


@functools.cache
def load() -> Digits:
    with np.load(DATA_FILE) as data:
        return Digits(
            x_train=_frozen(data["x_train"].astype(np.uint8)),
            y_train=_frozen(data["y_train"].astype(np.int64)),
            x_test=_frozen(data["x_test"].astype(np.uint8)),
            y_test=_frozen(data["y_test"].astype(np.int64)),
        )


def scale(pixels: npt.NDArray[np.uint8]) -> Floats:
    """0-255 ink levels to 0-1, the range the network's starting weights are sized for."""
    return (pixels.astype(np.float32) / np.float32(255)).astype(np.float32)
