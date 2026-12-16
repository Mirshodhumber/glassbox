import httpx
import pytest

from glassbox_api.journeys.house_prices import dataset
from glassbox_api.journeys.house_prices.dataset import FEATURES
from glassbox_api.journeys.house_prices.examples import EXAMPLES
from glassbox_api.routes.predict import HousePriceInput

URL = "/api/v1/predict/house-prices"
TYPICAL = EXAMPLES[0].features


async def test_prediction_is_explained_and_adds_up(client: httpx.AsyncClient) -> None:
    r = await client.post(URL, json=TYPICAL)
    assert r.status_code == 200, r.text
    body = r.json()
    assert set(body["contributions"]) == set(FEATURES)
    assert body["baseline"] + sum(body["contributions"].values()) == pytest.approx(
        body["price"], abs=1
    )
    assert 50_000 < body["price"] < 500_000
    assert body["model"] == "linear-regression"


async def test_richer_neighbourhood_is_predicted_higher(client: httpx.AsyncClient) -> None:
    poorer = (await client.post(URL, json={**TYPICAL, "median_income": 2.0})).json()
    richer = (await client.post(URL, json={**TYPICAL, "median_income": 8.0})).json()
    assert richer["price"] > poorer["price"]


@pytest.mark.parametrize(
    ("field", "value"),
    [("median_income", 50), ("latitude", 10), ("house_age", -1), ("bedrooms_per_room", 2)],
)
async def test_out_of_range_input_is_422_naming_the_field(
    client: httpx.AsyncClient, field: str, value: float
) -> None:
    r = await client.post(URL, json={**TYPICAL, field: value})
    assert r.status_code == 422
    assert field in r.text


async def test_missing_field_is_422(client: httpx.AsyncClient) -> None:
    incomplete = {k: v for k, v in TYPICAL.items() if k != "latitude"}
    assert (await client.post(URL, json=incomplete)).status_code == 422


def test_input_bounds_cover_every_cleaned_row() -> None:
    table = dataset.engineer(dataset.clean(dataset.load_raw()).table)
    schema = HousePriceInput.model_json_schema()["properties"]
    for feature in FEATURES:
        assert schema[feature]["minimum"] <= table[feature].min()
        assert schema[feature]["maximum"] >= table[feature].max()
