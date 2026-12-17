"""Prepare a hand-drawn digit the way the MNIST digits were prepared.

MNIST's creators fitted each digit into a 20x20 box, keeping its proportions, then placed it in the
28x28 image so that its centre of mass sat in the middle. A network trained on those images reads a
digit drawn small or off to one side much better once it gets the same treatment.
"""

import numpy as np
import numpy.typing as npt

SIZE = 28
BOX = 20
CENTRE = (SIZE - 1) / 2


def _resize(image: npt.NDArray[np.float64], height: int, width: int) -> npt.NDArray[np.float64]:
    """Bilinear resampling, sampling at the centre of each new pixel."""
    rows = np.clip((np.arange(height) + 0.5) * image.shape[0] / height - 0.5, 0, image.shape[0] - 1)
    cols = np.clip((np.arange(width) + 0.5) * image.shape[1] / width - 0.5, 0, image.shape[1] - 1)
    r0, c0 = np.floor(rows).astype(int), np.floor(cols).astype(int)
    r1, c1 = np.minimum(r0 + 1, image.shape[0] - 1), np.minimum(c0 + 1, image.shape[1] - 1)
    fr, fc = (rows - r0)[:, None], (cols - c0)[None, :]
    top = image[r0][:, c0] * (1 - fc) + image[r0][:, c1] * fc
    bottom = image[r1][:, c0] * (1 - fc) + image[r1][:, c1] * fc
    resized: npt.NDArray[np.float64] = top * (1 - fr) + bottom * fr
    return resized


def prepare_drawing(pixels: npt.NDArray[np.uint8]) -> npt.NDArray[np.uint8]:
    """Fit the ink into a 20x20 box and centre it by mass in a 28x28 image. Blank stays blank."""
    ys, xs = np.nonzero(pixels)
    if len(ys) == 0:
        return np.zeros((SIZE, SIZE), np.uint8)
    crop = pixels[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1].astype(np.float64)
    scale = BOX / max(crop.shape)
    height, width = (max(1, round(side * scale)) for side in crop.shape)
    fitted = _resize(crop, height, width)
    mass = fitted.sum()
    cy = (fitted.sum(axis=1) * np.arange(height)).sum() / mass
    cx = (fitted.sum(axis=0) * np.arange(width)).sum() / mass
    top, left = round(CENTRE - cy), round(CENTRE - cx)
    canvas = np.zeros((SIZE, SIZE))
    # Place the fitted digit, clipping whatever would fall outside the 28x28 frame.
    y0, x0 = max(top, 0), max(left, 0)
    y1, x1 = min(top + height, SIZE), min(left + width, SIZE)
    canvas[y0:y1, x0:x1] = fitted[y0 - top : y1 - top, x0 - left : x1 - left]
    return np.clip(np.rint(canvas), 0, 255).astype(np.uint8)
