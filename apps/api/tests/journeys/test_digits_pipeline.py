import pytest
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncEngine

from glassbox_api.journeys.digits import model
from glassbox_api.journeys.digits.pipeline import CHECKPOINTS_PER_EPOCH, DigitsParams, run_digits
from glassbox_api.tracing import EventBus, RunKind, SqlTraceStore, Status, Tracer

TOP_LEVEL = ["load_data", "scale_pixels", "build_network", "train", "evaluate", "predict_example"]


async def _train(engine: AsyncEngine, params: DigitsParams) -> tuple[dict, SqlTraceStore, str]:
    store = SqlTraceStore(engine, max_runs=10)
    tracer = Tracer(store, EventBus())
    async with tracer.run(RunKind.TRAIN, "test") as run:
        result = await run_digits(run, params)
        run.set_result(result)
    return result, store, run.id


async def test_records_every_step_and_checkpoint(engine: AsyncEngine) -> None:
    result, store, run_id = await _train(engine, DigitsParams(epochs=1))
    spans = await store.get_spans(run_id)
    assert [s.name for s in spans if s.parent_id is None] == TOP_LEVEL
    assert all(s.status == Status.OK for s in spans)
    train_id = next(s.id for s in spans if s.name == "train")
    checkpoints = [s for s in spans if s.parent_id == train_id]
    assert len(checkpoints) == CHECKPOINTS_PER_EPOCH
    last = checkpoints[-1].attributes
    assert last["epoch"] == 1
    assert isinstance(last["filters"], list) and len(last["filters"]) == model.FILTERS
    assert last["active_filters"] == model.FILTERS
    assert result["accuracy"] >= 0.85
    assert result["stuck"] is False
    network = next(s for s in spans if s.name == "build_network").attributes
    assert network["parameters"] == 8 * 9 + 8 + 8 * 13 * 13 * 10 + 10
    assert network["batches_per_epoch"] == 188 and network["batch_size"] == 32
    metrics = await store.get_metrics(run_id)
    assert {m.name for m in metrics} >= {"train_loss", "val_loss", "val_accuracy"}


async def test_a_step_too_big_is_reported_as_stuck(engine: AsyncEngine) -> None:
    result, store, run_id = await _train(engine, DigitsParams(epochs=1, learning_rate=1.0))
    assert result["stuck"] is True
    assert result["accuracy"] == pytest.approx(0.1)
    train = next(s for s in await store.get_spans(run_id) if s.name == "train")
    assert "switched off" in str(train.output_preview)


async def test_overshooting_steps_are_reported_as_diverged(
    engine: AsyncEngine, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(model, "DIVERGED_LOSS", 0.0)  # every batch now counts as overshooting
    result, store, run_id = await _train(engine, DigitsParams(epochs=1))
    assert result == {"diverged": True, "epochs_completed": 1}
    names = [s.name for s in await store.get_spans(run_id) if s.parent_id is None]
    assert names == ["load_data", "scale_pixels", "build_network", "train"]


@pytest.mark.parametrize(
    "params", [{"epochs": 0}, {"epochs": 11}, {"learning_rate": 0}, {"learning_rate": 3}, {"x": 1}]
)
def test_params_are_bounded(params: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        DigitsParams.model_validate(params)
