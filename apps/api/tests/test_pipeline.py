import pytest
from pydantic import ValidationError

from glassbox_api.pipelines.linear_regression import LinearRegressionParams, run_linear_regression
from glassbox_api.tracing import EventBus, InMemoryTraceStore, RunKind, Status, Tracer


async def _train(
    params: LinearRegressionParams,
) -> tuple[dict[str, object], InMemoryTraceStore, str]:
    store = InMemoryTraceStore(max_runs=10)
    tracer = Tracer(store, EventBus())
    async with tracer.run(RunKind.TRAIN, "test") as run:
        result = await run_linear_regression(run, params)
    return result, store, run.id


async def test_defaults_learn_a_good_model() -> None:
    result, _, _ = await _train(LinearRegressionParams())
    assert isinstance(result["r2"], float) and result["r2"] > 0.8
    assert isinstance(result["mae"], float) and result["mae"] > 0


async def test_same_seed_same_result() -> None:
    first, _, _ = await _train(LinearRegressionParams(seed=7))
    second, _, _ = await _train(LinearRegressionParams(seed=7))
    assert first == second


async def test_records_the_six_steps_in_order() -> None:
    _, store, run_id = await _train(LinearRegressionParams())
    spans = await store.get_spans(run_id)
    top = [s.name for s in spans if s.parent_id is None]
    assert top == ["load_data", "split", "scale_features", "train", "evaluate", "predict_example"]
    assert all(s.status == Status.OK for s in spans)


async def test_epoch_spans_show_loss_going_down() -> None:
    _, store, run_id = await _train(LinearRegressionParams(epochs=50))
    spans = await store.get_spans(run_id)
    train = next(s for s in spans if s.name == "train")
    epochs = [s for s in spans if s.parent_id == train.id]
    assert len(epochs) >= 5
    assert epochs[-1].attributes["epoch"] == 50
    first_loss, last_loss = epochs[0].attributes["loss"], epochs[-1].attributes["loss"]
    assert isinstance(first_loss, float) and isinstance(last_loss, float)
    assert first_loss > last_loss


async def test_prediction_is_explained_by_feature_contributions() -> None:
    _, store, run_id = await _train(LinearRegressionParams())
    spans = await store.get_spans(run_id)
    predict = next(s for s in spans if s.name == "predict_example")
    contributions = predict.attributes["contributions"]
    assert isinstance(contributions, dict)
    assert set(contributions) == {"size_m2", "rooms", "age_years"}


@pytest.mark.parametrize(
    "bad",
    [{"epochs": 0}, {"epochs": 501}, {"learning_rate": -1}, {"samples": 10}, {"extra": 1}],
)
def test_params_are_validated(bad: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        LinearRegressionParams.model_validate(bad)
