import asyncio
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field

from glassbox_api.journeys.house_prices.reference import reference
from glassbox_api.tracing.models import ResponseModel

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
