import base64

import httpx
import pytest

BASE = "/api/v1/journeys"
STATIONS = ["data", "prepare", "network", "train", "evaluate", "predict"]


def _bytes(encoded: str) -> bytes:
    return base64.b64decode(encoded)


async def test_digits_is_listed_beside_house_prices(client: httpx.AsyncClient) -> None:
    journeys = {j["slug"]: j for j in (await client.get(BASE)).json()}
    assert {"house-prices", "digits"} <= set(journeys)
    assert journeys["digits"]["station_count"] == 6


async def test_journey_has_stations_in_order_and_credits_mnist(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/digits")).json()
    assert [s["slug"] for s in body["stations"]] == STATIONS
    assert [s["order"] for s in body["stations"]] == [1, 2, 3, 4, 5, 6]
    assert body["dataset"]["rows"] == 7_000
    assert "MNIST" in body["dataset"]["name"]
    assert "Share Alike" in body["dataset"]["license"]


@pytest.mark.parametrize("station", STATIONS)
async def test_each_station_returns_its_kind(client: httpx.AsyncClient, station: str) -> None:
    r = await client.get(f"{BASE}/digits/stations/{station}")
    assert r.status_code == 200, r.text
    assert r.json()["kind"] == f"digits_{station}"


async def test_data_station_carries_real_images(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/digits/stations/data")).json()
    assert body["per_digit"] == [600] * 10
    assert {s["label"] for s in body["samples"]} == set(range(10))
    assert all(len(_bytes(s["pixels"])) == 784 for s in body["samples"])
    assert 0.7 < body["blank_fraction"] < 0.9


async def test_prepare_station_has_an_average_of_each_digit(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/digits/stations/prepare")).json()
    assert len(body["mean_digits"]) == 10
    assert all(len(_bytes(m)) == 784 for m in body["mean_digits"])
    assert len(_bytes(body["pixel_spread"])) == 784
    assert body["unused_pixels"] > 0


async def test_network_station_follows_one_digit_through_every_layer(
    client: httpx.AsyncClient,
) -> None:
    body = (await client.get(f"{BASE}/digits/stations/network")).json()
    assert [layer["name"] for layer in body["layers"]] == [
        "input",
        "conv 3x3",
        "relu",
        "max-pool 2x2",
        "dense",
        "softmax",
    ]
    assert body["parameters"] == sum(layer["parameters"] for layer in body["layers"])
    assert len(body["filters"]) == 8 and all(len(f) == 9 for f in body["filters"])
    assert all(len(_bytes(m)) == 26 * 26 for m in body["feature_maps"])
    assert all(len(_bytes(m)) == 13 * 13 for m in body["pooled_maps"])
    assert sum(body["probabilities"]) == pytest.approx(1.0, abs=1e-3)
    assert body["predicted"] == body["example"]["label"]


async def test_train_station_shows_the_network_learning(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/digits/stations/train")).json()
    points = body["checkpoints"]
    assert len(points) == body["epochs"] * 4
    assert points[-1]["accuracy"] > points[0]["accuracy"]
    assert points[-1]["accuracy"] >= 0.93
    assert len(body["initial_filters"]) == 8


async def test_train_station_measures_the_untrained_network(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/digits/stations/train")).json()
    start = body["initial_accuracy"]
    assert 0 < start < 0.3, "random weights read digits little better than guessing"
    assert start < body["checkpoints"][0]["accuracy"]


async def test_evaluate_station_counts_every_test_digit(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/digits/stations/evaluate")).json()
    assert sum(map(sum, body["confusion"])) == 1000
    assert body["accuracy"] >= 0.93
    assert body["baseline_accuracy"] == 0.1
    assert body["mistakes"], "a network this small makes some mistakes"
    assert all(m["image"]["label"] != m["predicted"] for m in body["mistakes"])


async def test_predict_station_offers_one_example_of_each_digit(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/digits/stations/predict")).json()
    assert sorted(e["label"] for e in body["examples"]) == list(range(10))
