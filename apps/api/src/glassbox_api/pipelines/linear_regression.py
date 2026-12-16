"""Predict house prices with linear regression trained by gradient descent.

Small on purpose: every step is real (real data generation, real training, real metrics) and fast
enough to watch live. ``pace_ms`` adds a pause between recorded epochs — slow motion, not fake data.
"""

import asyncio

import numpy as np
from numpy.typing import NDArray
from pydantic import BaseModel, ConfigDict, Field, JsonValue

from glassbox_api.tracing import RunHandle, SpanType

FEATURES = ("size_m2", "rooms", "age_years")
EXAMPLE_HOUSE = {"size_m2": 120.0, "rooms": 4.0, "age_years": 10.0}
CHECKPOINTS = 10

Array = NDArray[np.float64]


class LinearRegressionParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    epochs: int = Field(60, ge=1, le=500, description="Passes of gradient descent over the data.")
    learning_rate: float = Field(0.1, ge=0.0001, le=1.0, description="Step size per update.")
    samples: int = Field(300, ge=50, le=2000, description="Houses to generate.")
    seed: int = Field(42, ge=0, le=2**31 - 1, description="Random seed, for repeatable runs.")
    pace_ms: int = Field(0, ge=0, le=500, description="Pause after each recorded epoch.")


def _generate_houses(rng: np.random.Generator, n: int) -> tuple[Array, Array]:
    size = rng.uniform(40, 220, n)
    rooms = np.clip(np.round(size / 32 + rng.normal(0, 0.7, n)), 1, 8)
    age = rng.uniform(0, 60, n)
    price = 50_000 + 1_800 * size + 12_000 * rooms - 900 * age + rng.normal(0, 25_000, n)
    return np.column_stack([size, rooms, age]), price


def _rows(x: Array, y: Array, limit: int = 5) -> list[dict[str, float]]:
    return [
        {
            **{f: round(float(v), 1) for f, v in zip(FEATURES, row, strict=True)},
            "price": round(float(p)),
        }
        for row, p in zip(x[:limit], y[:limit], strict=True)
    ]


async def run_linear_regression(
    run: RunHandle, params: LinearRegressionParams
) -> dict[str, JsonValue]:
    rng = np.random.default_rng(params.seed)

    async with run.span("load_data", SpanType.DATA, input={"samples": params.samples}) as step:
        x, y = _generate_houses(rng, params.samples)
        step.set_attribute("rows", int(x.shape[0]))
        step.set_attribute("columns", [*FEATURES, "price"])
        step.set_output(_rows(x, y))

    async with run.span("split", SpanType.DATA, input={"test_fraction": 0.2}) as step:
        order = rng.permutation(len(y))
        cut = int(len(y) * 0.8)
        train_idx, test_idx = order[:cut], order[cut:]
        x_train, y_train, x_test, y_test = x[train_idx], y[train_idx], x[test_idx], y[test_idx]
        step.set_attribute("train_rows", len(train_idx))
        step.set_attribute("test_rows", len(test_idx))

    async with run.span("scale_features", SpanType.DATA) as step:
        x_mean, x_std = x_train.mean(axis=0), x_train.std(axis=0)
        y_mean, y_std = float(y_train.mean()), float(y_train.std())
        xs_train = (x_train - x_mean) / x_std
        ys_train = (y_train - y_mean) / y_std
        step.set_attribute(
            "feature_means", {f: round(float(m), 2) for f, m in zip(FEATURES, x_mean, strict=True)}
        )
        step.set_attribute(
            "feature_stds", {f: round(float(s), 2) for f, s in zip(FEATURES, x_std, strict=True)}
        )

    weights = np.zeros(len(FEATURES))
    bias = 0.0
    every = max(1, params.epochs // CHECKPOINTS)
    loss = float("nan")
    async with run.span("train", SpanType.TRAIN, input=params.model_dump()) as step:
        for epoch in range(1, params.epochs + 1):
            error = xs_train @ weights + bias - ys_train
            loss = float(np.mean(error**2))
            weights -= params.learning_rate * 2 * (xs_train.T @ error) / len(error)
            bias -= params.learning_rate * 2 * float(error.mean())
            if epoch == 1 or epoch % every == 0 or epoch == params.epochs:
                async with run.span(f"epoch {epoch}", SpanType.TRAIN) as checkpoint:
                    checkpoint.set_attribute("epoch", epoch)
                    checkpoint.set_attribute("loss", round(loss, 6))
                    checkpoint.set_attribute(
                        "weights",
                        {f: round(float(w), 4) for f, w in zip(FEATURES, weights, strict=True)},
                    )
                await asyncio.sleep(params.pace_ms / 1000)
        step.set_attribute("final_loss", round(loss, 6))

    def predict(features: Array) -> Array:
        return ((features - x_mean) / x_std @ weights + bias) * y_std + y_mean

    async with run.span("evaluate", SpanType.EVAL, input={"rows": len(y_test)}) as step:
        predictions = predict(x_test)
        mae = float(np.mean(np.abs(predictions - y_test)))
        r2 = float(1 - np.sum((y_test - predictions) ** 2) / np.sum((y_test - y_test.mean()) ** 2))
        step.set_attribute("mae", round(mae, 2))
        step.set_attribute("r2", round(r2, 4))

    async with run.span("predict_example", SpanType.PREDICT, input=EXAMPLE_HOUSE) as step:
        house = np.array([EXAMPLE_HOUSE[f] for f in FEATURES])
        price = float(predict(house[np.newaxis, :])[0])
        scaled = (house - x_mean) / x_std
        step.set_attribute(
            "contributions",
            {
                f: round(float(w * s * y_std), 2)
                for f, w, s in zip(FEATURES, weights, scaled, strict=True)
            },
        )
        step.set_attribute("baseline", round(bias * y_std + y_mean, 2))
        step.set_output({"price": round(price)})

    real_weights = weights * y_std / x_std
    return {
        "r2": round(r2, 4),
        "mae": round(mae, 2),
        "weights": {f: round(float(w), 2) for f, w in zip(FEATURES, real_weights, strict=True)},
    }
