import base64

import httpx
import numpy as np
import pytest

from glassbox_api.journeys.digits import dataset, prepare

URL = "/api/v1/predict/digits"


def _pixels(image: np.ndarray) -> list[int]:
    return [int(v) for v in image.reshape(-1)]


def test_prepare_centres_and_sizes_the_ink_like_mnist() -> None:
    drawing = np.zeros((28, 28), np.uint8)
    drawing[2:8, 20:26] = 255  # a small blob in the top-right corner
    prepared = prepare.prepare_drawing(drawing)
    ys, xs = np.nonzero(prepared)
    assert prepared.shape == (28, 28)
    assert max(ys.max() - ys.min(), xs.max() - xs.min()) + 1 in (19, 20)
    weights = prepared.astype(float)
    cy = (weights.sum(axis=1) * np.arange(28)).sum() / weights.sum()
    cx = (weights.sum(axis=0) * np.arange(28)).sum() / weights.sum()
    assert cy == pytest.approx(13.5, abs=1.0)
    assert cx == pytest.approx(13.5, abs=1.0)


def test_prepare_leaves_a_blank_drawing_blank() -> None:
    assert not prepare.prepare_drawing(np.zeros((28, 28), np.uint8)).any()


async def test_reads_a_real_test_digit(client: httpx.AsyncClient) -> None:
    data = dataset.load()
    index = int(np.flatnonzero(data.y_test == 3)[0])
    r = await client.post(URL, json={"pixels": _pixels(data.x_test[index])})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["digit"] == 3
    assert sum(body["probabilities"]) == pytest.approx(1.0, abs=1e-3)
    assert body["confidence"] == pytest.approx(max(body["probabilities"]))
    assert body["blank"] is False
    assert len(base64.b64decode(body["prepared"])) == 28 * 28
    assert len(body["feature_maps"]) == 8
    assert all(len(base64.b64decode(m)) == 26 * 26 for m in body["feature_maps"])
    assert all(len(base64.b64decode(m)) == 13 * 13 for m in body["pooled_maps"])


async def test_a_blank_drawing_is_answered_honestly(client: httpx.AsyncClient) -> None:
    r = await client.post(URL, json={"pixels": [0] * 784})
    assert r.status_code == 200, r.text
    assert r.json()["blank"] is True


@pytest.mark.parametrize("pixels", [[0] * 783, [0] * 785, [0] * 783 + [256], [0] * 783 + [-1]])
async def test_bad_pixels_are_rejected(client: httpx.AsyncClient, pixels: list[int]) -> None:
    r = await client.post(URL, json={"pixels": pixels})
    assert r.status_code == 422
    assert r.headers["content-type"].startswith("application/problem+json")
