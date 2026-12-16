import httpx
import pytest

STATIONS = ["data", "clean", "features", "train", "evaluate", "predict"]
BASE = "/api/v1/journeys"


async def test_list_has_house_prices_with_six_stations(client: httpx.AsyncClient) -> None:
    r = await client.get(BASE)
    assert r.status_code == 200
    (journey,) = r.json()
    assert journey["slug"] == "house-prices"
    assert journey["station_count"] == 6


async def test_journey_lists_stations_in_order_with_dataset(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/house-prices")).json()
    assert [s["slug"] for s in body["stations"]] == STATIONS
    assert [s["order"] for s in body["stations"]] == [1, 2, 3, 4, 5, 6]
    assert body["dataset"]["rows"] == 20_640
    assert "Census" in body["dataset"]["source"]


@pytest.mark.parametrize("station", STATIONS)
async def test_each_station_returns_its_kind(client: httpx.AsyncClient, station: str) -> None:
    r = await client.get(f"{BASE}/house-prices/stations/{station}")
    assert r.status_code == 200, r.text
    assert r.json()["kind"] == station


async def test_data_station_profiles_columns_and_caps_samples(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/house-prices/stations/data")).json()
    assert body["row_count"] == 20_640
    assert len(body["columns"]) == 9
    income = next(c for c in body["columns"] if c["name"] == "median_income")
    assert sum(income["histogram"]["counts"]) == 20_640
    assert len(income["histogram"]["edges"]) == len(income["histogram"]["counts"]) + 1
    assert 0 < len(body["points"]) <= 1_500
    assert len(body["sample_rows"]) <= 10


async def test_clean_station_rules_chain(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/house-prices/stations/clean")).json()
    rules = body["rules"]
    assert rules[0]["rows_before"] == body["rows_before"] == 20_640
    assert rules[-1]["rows_after"] == body["rows_after"]
    assert all(r["removed"] == r["rows_before"] - r["rows_after"] for r in rules)
    assert sum(body["price_after"]["counts"]) == body["rows_after"]


async def test_clean_station_points_show_every_rule(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/house-prices/stations/clean")).json()
    points = body["points"]
    assert 0 < len(points) <= 1_500
    assert {p["removed_by"] for p in points} == {None, *(r["name"] for r in body["rules"])}
    for rule in body["rules"]:
        shown = sum(p["removed_by"] == rule["name"] for p in points)
        assert shown == min(rule["removed"], 200)
    capped = [p for p in points if p["removed_by"] == "drop_capped_prices"]
    assert all(p["value"] >= 500_001 for p in capped)


async def test_features_station_ranks_income_as_strongest(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/house-prices/stations/features")).json()
    strongest = max(body["features"], key=lambda f: abs(f["correlation"]))
    assert strongest["name"] == "median_income"
    assert body["scatter"]["feature"] == "median_income"
    assert 0 < len(body["scatter"]["points"]) <= 1_500


async def test_feature_rows_have_every_feature_and_the_price(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/house-prices/stations/features")).json()
    assert 0 < len(body["rows"]) <= 800
    assert set(body["rows"][0]) == {f["name"] for f in body["features"]} | {body["target"]}


def _plane(model: dict, means: dict, row: dict) -> float:
    terms = (c * (row[f] - means[f]) for f, c in model["coefficients"].items())
    return model["baseline"] + sum(terms)


async def test_train_history_is_the_model_after_every_epoch(client: httpx.AsyncClient) -> None:
    train = (await client.get(f"{BASE}/house-prices/stations/train")).json()
    history = train["history"]
    assert [h["epoch"] for h in history] == list(range(1, int(train["params"]["epochs"]) + 1))
    assert history[0]["coefficients"] != history[-1]["coefficients"]
    assert set(train["feature_means"]) == set(history[-1]["coefficients"])
    assert 0 < len(train["rows"]) <= 800
    predict = (await client.get(f"{BASE}/house-prices/stations/predict")).json()
    example = predict["examples"][0]
    price = _plane(history[-1], train["feature_means"], example["features"])
    assert price == pytest.approx(example["price"], abs=5)


async def test_evaluate_rows_carry_the_model_prediction(client: httpx.AsyncClient) -> None:
    train = (await client.get(f"{BASE}/house-prices/stations/train")).json()
    rows = (await client.get(f"{BASE}/house-prices/stations/evaluate")).json()["rows"]
    assert 0 < len(rows) <= 800
    assert {"median_house_value", "predicted"} <= set(rows[0])
    for row in rows[:20]:
        assert row["predicted"] == pytest.approx(
            _plane(train["history"][-1], train["feature_means"], row), abs=5
        )


async def test_train_and_evaluate_stations_agree(client: httpx.AsyncClient) -> None:
    train = (await client.get(f"{BASE}/house-prices/stations/train")).json()
    evaluate = (await client.get(f"{BASE}/house-prices/stations/evaluate")).json()
    curve = train["loss_curve"]
    assert len(curve) == train["params"]["epochs"]
    assert curve[-1]["val_loss"] < curve[0]["val_loss"]
    assert evaluate["model"]["mae"] < evaluate["baseline"]["mae"]
    assert evaluate["model"]["r2"] > 0.58
    assert 0 < len(evaluate["predicted_vs_actual"]) <= 1_500


async def test_predict_station_examples_match_the_predict_endpoint(
    client: httpx.AsyncClient,
) -> None:
    station = (await client.get(f"{BASE}/house-prices/stations/predict")).json()
    example = station["examples"][0]
    r = await client.post("/api/v1/predict/house-prices", json=example["features"])
    assert r.json()["price"] == pytest.approx(example["price"], abs=1)
    assert {f["name"] for f in station["ranges"]} == set(example["features"])


@pytest.mark.parametrize("path", ["/nope", "/nope/stations/data", "/house-prices/stations/nope"])
async def test_unknown_slugs_are_404_problems(client: httpx.AsyncClient, path: str) -> None:
    r = await client.get(f"{BASE}{path}")
    assert r.status_code == 404
    assert r.headers["content-type"].startswith("application/problem+json")


async def test_large_station_payloads_are_compressed(client: httpx.AsyncClient) -> None:
    r = await client.get(f"{BASE}/house-prices/stations/data", headers={"Accept-Encoding": "gzip"})
    assert r.headers["content-encoding"] == "gzip"
