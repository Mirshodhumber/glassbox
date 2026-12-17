import numpy as np

from glassbox_api.journeys.digits import dataset


def test_sample_is_balanced_and_in_range() -> None:
    data = dataset.load()
    assert data.x_train.shape == (6000, 28, 28)
    assert data.x_test.shape == (1000, 28, 28)
    assert data.x_train.dtype == np.uint8
    assert np.bincount(data.y_train, minlength=10).tolist() == [600] * 10
    assert np.bincount(data.y_test, minlength=10).tolist() == [100] * 10


def test_load_is_cached() -> None:
    assert dataset.load() is dataset.load()


def test_scale_maps_pixels_to_zero_one() -> None:
    pixels = np.array([[0, 128, 255]], dtype=np.uint8)
    scaled = dataset.scale(pixels)
    assert scaled.dtype == np.float32
    assert scaled.tolist() == [[0.0, np.float32(128 / 255), 1.0]]
