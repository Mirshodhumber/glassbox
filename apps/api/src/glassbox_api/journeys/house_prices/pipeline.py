"""The live, traced training run for Journey 1: every stage becomes a span you can inspect.

Uses the same ``dataset`` and ``model`` functions as the station pages, so what the journey shows
and what a live run does are one and the same. ``pace_ms`` pauses between recorded epochs: slow
motion for watching, never invented data.
"""

import asyncio

import numpy as np
from pydantic import BaseModel, ConfigDict, Field, JsonValue

from glassbox_api.journeys.house_prices import dataset, model
from glassbox_api.journeys.house_prices.dataset import FEATURES, TARGET
from glassbox_api.journeys.house_prices.examples import EXAMPLES
from glassbox_api.tracing import RunHandle, SpanType

TEST_FRACTION = 0.2
CHECKPOINTS = 10
SAMPLE_ROWS = 5


class HousePricesParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    epochs: int = Field(150, ge=1, le=1000, description="Passes of gradient descent over the data.")
    learning_rate: float = Field(0.1, ge=0.0001, le=1.0, description="Step size per update.")
    seed: int = Field(42, ge=0, le=2**31 - 1, description="Shuffles the train/test split.")
    pace_ms: int = Field(0, ge=0, le=500, description="Pause after each recorded epoch.")


def _round(values: dict[str, float], digits: int = 2) -> dict[str, JsonValue]:
    return {k: round(v, digits) for k, v in values.items()}


def _sample(table: dataset.Table, columns: tuple[str, ...]) -> list[dict[str, float]]:
    return [
        {c: round(float(table[c][i]), 4) for c in columns}
        for i in range(min(SAMPLE_ROWS, len(table[TARGET])))
    ]


async def run_house_prices(run: RunHandle, params: HousePricesParams) -> dict[str, JsonValue]:
    async with run.span("load_data", SpanType.DATA, input={"source": "1990 US Census"}) as step:
        raw = dataset.load_raw()
        step.set_attribute("rows", len(raw[TARGET]))
        step.set_attribute("columns", list(raw))
        step.set_output(_sample(raw, tuple(raw)))

    async with run.span("clean", SpanType.DATA, input={"rows": len(raw[TARGET])}) as step:
        cleaned = dataset.clean(raw)
        for rule in cleaned.steps:
            async with run.span(rule.name, SpanType.DATA) as child:
                child.set_attribute("rows_before", rule.rows_before)
                child.set_attribute("rows_after", rule.rows_after)
                child.set_attribute("removed", rule.rows_before - rule.rows_after)
                child.set_output(rule.description)
        step.set_attribute("rows", len(cleaned.table[TARGET]))

    async with run.span("engineer_features", SpanType.DATA) as step:
        table = dataset.engineer(cleaned.table)
        step.set_attribute("features", list(FEATURES))
        step.set_output(_sample(table, (*FEATURES, TARGET)))

    async with run.span(
        "split", SpanType.DATA, input={"test_fraction": TEST_FRACTION, "seed": params.seed}
    ) as step:
        x, y = dataset.matrix(table, FEATURES), table[TARGET]
        train_idx, test_idx = dataset.split(len(y), TEST_FRACTION, params.seed)
        x_train, y_train, x_test, y_test = x[train_idx], y[train_idx], x[test_idx], y[test_idx]
        step.set_attribute("train_rows", len(train_idx))
        step.set_attribute("test_rows", len(test_idx))

    async with run.span("scale_features", SpanType.DATA) as step:
        optimiser = model.GradientDescent(
            x_train, y_train, x_test, y_test, FEATURES, params.learning_rate
        )
        scaler = optimiser.scaler
        step.set_attribute("feature_means", _round(dict(zip(FEATURES, scaler.mean, strict=True))))
        step.set_attribute("feature_stds", _round(dict(zip(FEATURES, scaler.std, strict=True))))

    every = max(1, params.epochs // CHECKPOINTS)
    async with run.span("train", SpanType.TRAIN, input=params.model_dump()) as step:
        stats = None
        for epoch in range(1, params.epochs + 1):
            stats = optimiser.step()
            # A loss that explodes may reach inf or NaN, which can't be stored or sent as JSON.
            if not np.isfinite([stats.train_loss, stats.val_loss]).all():
                break
            run.record_metric("train_loss", epoch, stats.train_loss)
            run.record_metric("val_loss", epoch, stats.val_loss)
            if epoch == 1 or epoch % every == 0 or epoch == params.epochs or stats.diverged:
                snapshot = optimiser.model()
                async with run.span(f"epoch {epoch}", SpanType.TRAIN) as checkpoint:
                    checkpoint.set_attribute("epoch", epoch)
                    checkpoint.set_attribute("train_loss", round(stats.train_loss, 6))
                    checkpoint.set_attribute("val_loss", round(stats.val_loss, 6))
                    checkpoint.set_attribute(
                        "weights", _round(dict(zip(FEATURES, optimiser.weights, strict=True)), 4)
                    )
                    checkpoint.set_attribute("baseline", round(snapshot.baseline, 2))
                    checkpoint.set_attribute("coefficients", _round(snapshot.coefficients(), 4))
                await asyncio.sleep(params.pace_ms / 1000)
            if stats.diverged:
                break
        assert stats is not None
        diverged = stats.diverged
        step.set_attribute("diverged", diverged)
        step.set_attribute("epochs_completed", stats.epoch)
        if diverged:
            step.set_output(
                f"Stopped at epoch {stats.epoch}: the learning rate {params.learning_rate} "
                "overshoots, so every step makes the error bigger instead of smaller."
            )
        else:
            step.set_attribute("final_train_loss", round(stats.train_loss, 6))
            step.set_attribute("final_val_loss", round(stats.val_loss, 6))
    if diverged:
        return {"diverged": True, "epochs_completed": stats.epoch}
    trained = optimiser.model()

    async with run.span("evaluate", SpanType.EVAL, input={"rows": len(y_test)}) as step:
        scores = model.evaluate(trained, x_test, y_test)
        baseline = model.baseline_scores(y_train, y_test)
        for key, value in (
            ("mae", scores.mae),
            ("rmse", scores.rmse),
            ("baseline_mae", baseline.mae),
        ):
            step.set_attribute(key, round(value, 2))
        step.set_attribute("r2", round(scores.r2, 4))

    example = EXAMPLES[0]
    async with run.span("predict_example", SpanType.PREDICT, input=example.features) as step:
        explanation = trained.explain(example.features)
        step.set_attribute("example", example.title)
        step.set_attribute("contributions", _round(explanation.contributions))
        step.set_attribute("baseline", round(explanation.baseline, 2))
        step.set_attribute("price", round(explanation.price, 2))
        step.set_output({"price": round(explanation.price)})

    return {
        "r2": round(scores.r2, 4),
        "mae": round(scores.mae, 2),
        "rmse": round(scores.rmse, 2),
        "baseline_mae": round(baseline.mae, 2),
        "coefficients": _round(trained.coefficients()),
        "train_rows": int(np.size(train_idx)),
    }
