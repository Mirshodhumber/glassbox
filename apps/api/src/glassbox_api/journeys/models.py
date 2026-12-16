"""What the journey endpoints return. Each station has its own payload, told apart by ``kind``."""

from typing import Annotated, Literal

from pydantic import Field

from glassbox_api.tracing.models import ResponseModel


class DatasetInfo(ResponseModel):
    name: str
    source: str
    license: str
    url: str
    rows: int
    row_meaning: str = Field(description="What one row stands for.")


class StationSummary(ResponseModel):
    slug: str
    order: int
    title: str
    summary: str


class JourneySummary(ResponseModel):
    slug: str
    title: str
    summary: str
    station_count: int


class Journey(JourneySummary):
    dataset: DatasetInfo
    stations: list[StationSummary]


class Histogram(ResponseModel):
    """``counts[i]`` values fall between ``edges[i]`` and ``edges[i + 1]``."""

    edges: list[float]
    counts: list[int]


class ColumnProfile(ResponseModel):
    name: str
    label: str
    unit: str
    description: str
    mean: float
    std: float
    min: float
    max: float
    histogram: Histogram


class GeoPoint(ResponseModel):
    longitude: float
    latitude: float
    value: float


class Point(ResponseModel):
    x: float
    y: float


class DataStation(ResponseModel):
    kind: Literal["data"] = "data"
    row_count: int
    columns: list[ColumnProfile]
    sample_rows: list[dict[str, float]]
    points: list[GeoPoint] = Field(
        description="A random sample of rows on the map, valued by price."
    )


class CleaningRule(ResponseModel):
    name: str
    description: str
    rows_before: int
    rows_after: int
    removed: int


class CleanPoint(ResponseModel):
    longitude: float
    latitude: float
    value: float
    removed_by: str | None = Field(description="The rule that dropped this row; null if kept.")


class CleanStation(ResponseModel):
    kind: Literal["clean"] = "clean"
    rows_before: int
    rows_after: int
    rules: list[CleaningRule]
    price_before: Histogram
    price_after: Histogram
    points: list[CleanPoint] = Field(
        description="Every rule's removed rows (up to 200 each) and a random sample of kept rows."
    )


class FeatureInfo(ResponseModel):
    name: str
    label: str
    unit: str
    description: str
    engineered: bool = Field(description="Derived from other columns rather than measured.")
    correlation: float = Field(description="Pearson correlation with the price, -1 to 1.")
    mean: float
    std: float


class Scatter(ResponseModel):
    feature: str
    target: str
    points: list[Point]


class FeaturesStation(ResponseModel):
    kind: Literal["features"] = "features"
    target: str
    features: list[FeatureInfo]
    scatter: Scatter
    rows: list[dict[str, float]] = Field(
        description="A random sample of cleaned rows: every feature plus the price."
    )


class LossPoint(ResponseModel):
    epoch: int
    train_loss: float
    val_loss: float


class EpochModel(ResponseModel):
    """The model after one epoch, in dollars.

    ``price = baseline + sum(coefficients[f] * (x[f] - feature_means[f]))``.
    """

    epoch: int
    baseline: float = Field(description="Predicted price when every feature is at its mean.")
    coefficients: dict[str, float]


class TrainStation(ResponseModel):
    kind: Literal["train"] = "train"
    params: dict[str, float]
    train_rows: int
    test_rows: int
    loss_curve: list[LossPoint]
    weights: dict[str, float] = Field(description="Learned weights on standardised features.")
    coefficients: dict[str, float] = Field(description="Dollars per one unit of each feature.")
    history: list[EpochModel] = Field(description="The model after every epoch.")
    feature_means: dict[str, float] = Field(description="Training-set mean of each feature.")
    rows: list[dict[str, float]] = Field(
        description="A random sample of training rows: every feature plus the price."
    )


class Scores(ResponseModel):
    mae: float
    rmse: float
    r2: float


class EvaluateStation(ResponseModel):
    kind: Literal["evaluate"] = "evaluate"
    test_rows: int
    model: Scores
    baseline: Scores = Field(description="Always guessing the average training price.")
    residuals: Histogram = Field(description="Predicted minus actual price, on the test set.")
    predicted_vs_actual: list[Point] = Field(description="x: actual price, y: predicted price.")
    rows: list[dict[str, float]] = Field(
        description="A random sample of test rows: every feature, the actual price and `predicted`."
    )


class FeatureRange(ResponseModel):
    name: str
    label: str
    unit: str
    min: float
    max: float


class ExamplePrediction(ResponseModel):
    slug: str
    title: str
    description: str
    features: dict[str, float]
    price: float
    contributions: dict[str, float]


class PredictStation(ResponseModel):
    kind: Literal["predict"] = "predict"
    baseline: float = Field(description="The price predicted when every feature is average.")
    ranges: list[FeatureRange]
    examples: list[ExamplePrediction]


StationData = Annotated[
    DataStation | CleanStation | FeaturesStation | TrainStation | EvaluateStation | PredictStation,
    Field(discriminator="kind"),
]
