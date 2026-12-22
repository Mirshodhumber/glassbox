import asyncio
from typing import Annotated, Literal

import numpy as np
from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field

from glassbox_api.journeys.digits import predict as digits_predict
from glassbox_api.journeys.digits.reference import reference as digits_reference
from glassbox_api.journeys.house_prices.reference import reference
from glassbox_api.journeys.language_model.engine import Writer
from glassbox_api.journeys.language_model.reference import reference as lm_reference
from glassbox_api.journeys.language_model.stations import to_engine_run, tokenize_result
from glassbox_api.journeys.lm_models import EngineRun, TokenizeResult
from glassbox_api.routes.runs import TracerDep
from glassbox_api.tracing.models import ResponseModel, RunKind, SpanType
from glassbox_api.visitors import limit_live_runs

router = APIRouter(prefix="/predict", tags=["predict"])


class HousePriceInput(BaseModel):
    """One neighbourhood. Bounds match the range of the cleaned training data."""

    model_config = ConfigDict(extra="forbid")

    median_income: float = Field(ge=0.4, le=15.1, description="In tens of thousands of 1990 $.")
    house_age: float = Field(ge=1, le=52, description="Median age of the homes, in years.")
    rooms_per_household: float = Field(ge=0.8, le=20)
    bedrooms_per_room: float = Field(ge=0.1, le=1)
    people_per_household: float = Field(ge=0.7, le=10)
    latitude: float = Field(ge=32.5, le=42)
    longitude: float = Field(ge=-124.4, le=-114.3)


class Prediction(ResponseModel):
    model: Literal["linear-regression"] = "linear-regression"
    price: float
    baseline: float = Field(description="The price when every feature is average.")
    contributions: dict[str, float] = Field(
        description="How many dollars each feature added (or took away) from the baseline."
    )


@router.post("/house-prices", summary="Predict a neighbourhood's median house value, explained")
async def predict_house_price(body: HousePriceInput) -> Prediction:
    ref = await asyncio.to_thread(reference)
    explanation = ref.trained.model.explain(body.model_dump())
    return Prediction(
        price=round(explanation.price, 2),
        baseline=round(explanation.baseline, 2),
        contributions={k: round(v, 2) for k, v in explanation.contributions.items()},
    )


class DigitInput(BaseModel):
    """A drawing, shrunk to 28x28 greyscale pixels."""

    model_config = ConfigDict(extra="forbid")

    pixels: list[Annotated[int, Field(ge=0, le=255)]] = Field(
        min_length=784,
        max_length=784,
        description="28x28 pixels, row by row from the top left: 0 is paper, 255 is full ink.",
    )


class DigitPrediction(ResponseModel):
    model: Literal["small-cnn"] = "small-cnn"
    digit: int = Field(ge=0, le=9)
    confidence: float = Field(description="The probability of the predicted digit.")
    probabilities: list[float] = Field(description="One probability per digit, 0 to 9.")
    blank: bool = Field(description="True when there was almost no ink to read.")
    prepared: str = Field(
        description="The 28x28 image the network actually read (centred and sized like MNIST), "
        "as base64 bytes, 0 to 255."
    )
    feature_maps: list[str] = Field(
        description="What each of the 8 filters found: 26x26 maps after ReLU, base64 bytes."
    )
    pooled_maps: list[str] = Field(description="The same maps after 2x2 max-pooling: 13x13 each.")
    feature_max: float = Field(description="The response shown as 255 in every map.")


@router.post("/digits", summary="Read a handwritten digit, showing what each layer saw")
async def predict_digit(body: DigitInput) -> DigitPrediction:
    ref = await asyncio.to_thread(digits_reference)
    pixels = np.asarray(body.pixels, dtype=np.uint8)
    reading = await asyncio.to_thread(digits_predict.read_drawing, ref.network, pixels)
    return DigitPrediction(**vars(reading))


class TokenizeInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=500)


@router.post("/tokens", summary="Split text into the language model's tokens, merge by merge")
async def tokenize(body: TokenizeInput) -> TokenizeResult:
    ref = await asyncio.to_thread(lm_reference)
    return tokenize_result(ref.tok, body.text)


class NextTokensInput(BaseModel):
    """The start of a text, and how the tiny transformer should continue it."""

    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=200)
    max_new_tokens: int = Field(16, ge=1, le=40)
    temperature: float = Field(
        0.8, ge=0, le=1.5, description="0 always takes the top token; higher is more adventurous."
    )
    seed: int | None = Field(
        None, ge=0, le=2_147_483_647, description="The same seed repeats the same choices."
    )


@router.post(
    "/next-tokens",
    summary="Continue a text with the tiny transformer, keeping every calculation of every token",
    responses={429: {"description": "Too many live runs from this visitor (problem details)"}},
    dependencies=[Depends(limit_live_runs)],
)
async def next_tokens(body: NextTokensInput, tracer: TracerDep) -> EngineRun:
    ref = await asyncio.to_thread(lm_reference)
    name = f"Write: {body.text[:40]}{'…' if len(body.text) > 40 else ''}"
    async with tracer.run(RunKind.PREDICT, name, params=body.model_dump()) as run:
        async with run.span("tokenize", SpanType.DATA, input={"text": body.text}) as span:
            writer = Writer(
                ref.params,
                ref.cfg,
                ref.tok,
                body.text,
                body.max_new_tokens,
                body.temperature,
                body.seed,
            )
            span.set_output({"tokens": len(writer.prompt), "truncated": writer.truncated})
        async with run.span(
            "read prompt", SpanType.PREDICT, input={"tokens": len(writer.prompt) - 1}
        ) as span:
            span.set_attribute("multiply_adds", await asyncio.to_thread(writer.read_prompt))
        while not writer.finished:
            number = len(writer.steps) + 1
            async with run.span(f"token {number}", SpanType.PREDICT) as span:
                step = await asyncio.to_thread(writer.next_step)
                if step is not None:
                    picked = ref.tok.token_text(step.picked.id)
                    span.set_attribute("token_in", ref.tok.token_text(step.token_in))
                    span.set_attribute("picked", picked)
                    span.set_attribute("probability", round(step.picked.probability, 4))
                    span.set_attribute("multiply_adds", step.multiply_adds)
                    span.set_attribute("part_ms", {p.key: round(p.ms, 4) for p in step.parts})
                    span.set_output(
                        {
                            "picked": picked,
                            "top": [
                                {"text": ref.tok.token_text(c.id), "p": round(c.probability, 3)}
                                for c in step.top[:3]
                            ],
                        }
                    )
        result = to_engine_run(writer.result(), ref.tok, body.temperature, run.id)
        run.set_result(
            {
                "text": result.text,
                "tokens": len(result.steps),
                "stopped": result.stopped,
                "compute_ms": result.compute_ms,
            }
        )
    return result
