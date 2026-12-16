import pytest
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncEngine

from glassbox_api.journeys.house_prices.dataset import FEATURES
from glassbox_api.journeys.house_prices.pipeline import HousePricesParams, run_house_prices
from glassbox_api.tracing import EventBus, RunKind, SqlTraceStore, Status, Tracer

TOP_LEVEL = [
    "load_data",
    "clean",
    "engineer_features",
    "split",
    "scale_features",
    "train",
    "evaluate",
    "predict_example",
]


async def _train(engine: AsyncEngine, params: HousePricesParams) -> tuple[dict, SqlTraceStore, str]:
    store = SqlTraceStore(engine, max_runs=10)
    tracer = Tracer(store, EventBus())
    async with tracer.run(RunKind.TRAIN, "test") as run:
        result = await run_house_prices(run, params)
        run.set_result(result)
    return result, store, run.id


async def test_records_every_step_in_order(engine: AsyncEngine) -> None:
    _, store, run_id = await _train(engine, HousePricesParams(epochs=30))
    spans = await store.get_spans(run_id)
    assert [s.name for s in spans if s.parent_id is None] == TOP_LEVEL
    assert all(s.status == Status.OK for s in spans)
    clean_id = next(s.id for s in spans if s.name == "clean")
    rules = [s for s in spans if s.parent_id == clean_id]
    assert [s.name for s in rules] == [
        "drop_capped_prices",
        "drop_implausible_rooms",
        "drop_implausible_occupancy",
    ]
    assert all(isinstance(s.attributes["removed"], int) for s in rules)


async def test_training_checkpoints_and_metrics_cover_every_epoch(engine: AsyncEngine) -> None:
    _, store, run_id = await _train(engine, HousePricesParams(epochs=30))
    spans = await store.get_spans(run_id)
    train_id = next(s.id for s in spans if s.name == "train")
    checkpoints = [s for s in spans if s.parent_id == train_id]
    epochs = [s.attributes["epoch"] for s in checkpoints]
    assert epochs[0] == 1 and epochs[-1] == 30 and len(epochs) <= 12
    assert {"train_loss", "val_loss", "weights"} <= set(checkpoints[0].attributes)
    for name in ("train_loss", "val_loss"):
        values = await store.get_metrics(run_id, name=name)
        assert [m.step for m in values] == list(range(1, 31))


async def test_checkpoints_carry_the_model_in_dollars(engine: AsyncEngine) -> None:
    _, store, run_id = await _train(engine, HousePricesParams(epochs=30))
    spans = await store.get_spans(run_id)
    train_id = next(s.id for s in spans if s.name == "train")
    last = [s for s in spans if s.parent_id == train_id][-1]
    assert isinstance(last.attributes["baseline"], float)
    coefficients = last.attributes["coefficients"]
    assert isinstance(coefficients, dict)
    assert set(coefficients) == set(FEATURES)


async def test_a_diverging_run_stops_and_says_so(engine: AsyncEngine) -> None:
    result, store, run_id = await _train(engine, HousePricesParams(epochs=1000, learning_rate=1.0))
    assert result["diverged"] is True
    assert isinstance(result["epochs_completed"], int)
    assert result["epochs_completed"] < 1000
    spans = await store.get_spans(run_id)
    top = [s.name for s in spans if s.parent_id is None]
    assert top == TOP_LEVEL[: TOP_LEVEL.index("train") + 1]
    train = next(s for s in spans if s.name == "train")
    assert train.attributes["diverged"] is True
    run = await store.get_run(run_id)
    assert run is not None
    assert run.status == Status.OK


async def test_result_reports_scores_against_the_baseline(engine: AsyncEngine) -> None:
    result, _, _ = await _train(engine, HousePricesParams())
    assert result["r2"] > 0.58
    assert result["mae"] < result["baseline_mae"]
    assert set(result["coefficients"]) >= {"median_income", "latitude"}


async def test_example_prediction_is_explained(engine: AsyncEngine) -> None:
    _, store, run_id = await _train(engine, HousePricesParams(epochs=50))
    example = next(s for s in await store.get_spans(run_id) if s.name == "predict_example")
    contributions = example.attributes["contributions"]
    assert isinstance(contributions, dict)
    total = example.attributes["baseline"] + sum(contributions.values())
    assert total == pytest.approx(example.attributes["price"], abs=1)


async def test_same_seed_same_result(engine: AsyncEngine) -> None:
    first, _, _ = await _train(engine, HousePricesParams(epochs=20, seed=7))
    second, _, _ = await _train(engine, HousePricesParams(epochs=20, seed=7))
    assert first == second


@pytest.mark.parametrize(
    "bad", [{"epochs": 0}, {"epochs": 1001}, {"learning_rate": 2}, {"pace_ms": 501}, {"x": 1}]
)
def test_params_are_bounded(bad: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        HousePricesParams.model_validate(bad)
