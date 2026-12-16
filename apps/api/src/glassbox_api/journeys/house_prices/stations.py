"""The data behind each station of Journey 1, computed from the reference model and cached."""

from collections.abc import Callable
from functools import cache

import numpy as np
from numpy.typing import NDArray

from glassbox_api.journeys.house_prices import model
from glassbox_api.journeys.house_prices.dataset import FEATURES, RAW_COLUMNS, TARGET
from glassbox_api.journeys.house_prices.examples import EXAMPLES
from glassbox_api.journeys.house_prices.reference import reference
from glassbox_api.journeys.models import (
    CleaningRule,
    CleanStation,
    ColumnProfile,
    DataStation,
    EvaluateStation,
    ExamplePrediction,
    FeatureInfo,
    FeatureRange,
    FeaturesStation,
    GeoPoint,
    Histogram,
    LossPoint,
    Point,
    PredictStation,
    Scatter,
    Scores,
    StationData,
    StationSummary,
    TrainStation,
)

MAX_POINTS = 1_500
SAMPLE_ROWS = 8
BINS = 30
INCOME_UNIT = "$10,000s (1990)"

# name: (label, unit, description)
COLUMNS: dict[str, tuple[str, str, str]] = {
    "longitude": ("Longitude", "degrees", "How far west the block group is."),
    "latitude": ("Latitude", "degrees", "How far north the block group is."),
    "house_age": (
        "Median house age",
        "years",
        "Median age of the homes. The census capped it at 52.",
    ),
    "total_rooms": ("Total rooms", "rooms", "All rooms in all homes in the block group."),
    "total_bedrooms": ("Total bedrooms", "rooms", "All bedrooms in all homes in the block group."),
    "population": ("Population", "people", "People living in the block group."),
    "households": ("Households", "households", "Groups of people sharing a home."),
    "median_income": (
        "Median income",
        INCOME_UNIT,
        "Median household income, in tens of thousands of 1990 dollars.",
    ),
    "median_house_value": (
        "Median house value",
        "US$ (1990)",
        "What the model predicts: the median value of the homes.",
    ),
    "rooms_per_household": (
        "Rooms per household",
        "rooms",
        "Total rooms ÷ households: how roomy a typical home is.",
    ),
    "bedrooms_per_room": (
        "Bedrooms per room",
        "ratio",
        "Total bedrooms ÷ total rooms: low means more living space besides bedrooms.",
    ),
    "people_per_household": (
        "People per household",
        "people",
        "Population ÷ households: how crowded homes are.",
    ),
}
ENGINEERED = {"rooms_per_household", "bedrooms_per_room", "people_per_household"}

STATIONS = (
    StationSummary(
        slug="data",
        order=1,
        title="The data",
        summary="20,640 California neighbourhoods from the 1990 census: what each column means.",
    ),
    StationSummary(
        slug="clean",
        order=2,
        title="Cleaning",
        summary="Removing rows that would teach the model something untrue, and saying why.",
    ),
    StationSummary(
        slug="features",
        order=3,
        title="Features",
        summary="Turning raw totals into ratios the model can compare across neighbourhoods.",
    ),
    StationSummary(
        slug="train",
        order=4,
        title="Training",
        summary="Gradient descent nudges seven weights until the predictions stop improving.",
    ),
    StationSummary(
        slug="evaluate",
        order=5,
        title="Evaluation",
        summary="Testing on neighbourhoods the model never saw, against a no-model baseline.",
    ),
    StationSummary(
        slug="predict",
        order=6,
        title="Prediction",
        summary="Price a neighbourhood and see how much each feature added or took away.",
    ),
)


def _sample(n: int, k: int = MAX_POINTS, seed: int = 0) -> NDArray[np.intp]:
    if n <= k:
        return np.arange(n)
    return np.sort(np.random.default_rng(seed).choice(n, size=k, replace=False))


def _histogram(values: NDArray[np.float64], bins: int = BINS) -> Histogram:
    counts, edges = np.histogram(values, bins=bins)
    return Histogram(edges=[round(float(e), 4) for e in edges], counts=[int(c) for c in counts])


def _label(name: str) -> tuple[str, str, str]:
    return COLUMNS[name]


def _scores(scores: model.Scores) -> Scores:
    return Scores(mae=round(scores.mae, 2), rmse=round(scores.rmse, 2), r2=round(scores.r2, 4))


def _data() -> DataStation:
    raw = reference().raw
    rows = len(raw[TARGET])
    columns = [
        ColumnProfile(
            name=name,
            label=_label(name)[0],
            unit=_label(name)[1],
            description=_label(name)[2],
            mean=round(float(raw[name].mean()), 4),
            std=round(float(raw[name].std()), 4),
            min=round(float(raw[name].min()), 4),
            max=round(float(raw[name].max()), 4),
            histogram=_histogram(raw[name]),
        )
        for name in RAW_COLUMNS
    ]
    picked = _sample(rows)
    return DataStation(
        row_count=rows,
        columns=columns,
        sample_rows=[
            {c: round(float(raw[c][i]), 4) for c in RAW_COLUMNS} for i in picked[:SAMPLE_ROWS]
        ],
        points=[
            GeoPoint(
                longitude=float(raw["longitude"][i]),
                latitude=float(raw["latitude"][i]),
                value=float(raw[TARGET][i]),
            )
            for i in picked
        ],
    )


def _clean() -> CleanStation:
    ref = reference()
    steps = ref.cleaned.steps
    return CleanStation(
        rows_before=steps[0].rows_before,
        rows_after=steps[-1].rows_after,
        rules=[
            CleaningRule(
                name=s.name,
                description=s.description,
                rows_before=s.rows_before,
                rows_after=s.rows_after,
                removed=s.rows_before - s.rows_after,
            )
            for s in steps
        ],
        price_before=_histogram(ref.raw[TARGET]),
        price_after=_histogram(ref.cleaned.table[TARGET]),
    )


def _features() -> FeaturesStation:
    table = reference().table
    price = table[TARGET]
    features = [
        FeatureInfo(
            name=name,
            label=_label(name)[0],
            unit=_label(name)[1],
            description=_label(name)[2],
            engineered=name in ENGINEERED,
            correlation=round(float(np.corrcoef(table[name], price)[0, 1]), 4),
            mean=round(float(table[name].mean()), 4),
            std=round(float(table[name].std()), 4),
        )
        for name in FEATURES
    ]
    strongest = max(features, key=lambda f: abs(f.correlation)).name
    picked = _sample(len(price), seed=1)
    return FeaturesStation(
        target=TARGET,
        features=features,
        scatter=Scatter(
            feature=strongest,
            target=TARGET,
            points=[Point(x=float(table[strongest][i]), y=float(price[i])) for i in picked],
        ),
    )


def _train() -> TrainStation:
    ref = reference()
    trained = ref.trained
    return TrainStation(
        params={k: float(v) for k, v in ref.params.model_dump().items()},
        train_rows=len(ref.y_train),
        test_rows=len(ref.y_test),
        loss_curve=[
            LossPoint(
                epoch=h.epoch, train_loss=round(h.train_loss, 6), val_loss=round(h.val_loss, 6)
            )
            for h in trained.history
        ],
        weights={
            f: round(float(w), 4) for f, w in zip(FEATURES, trained.model.weights, strict=True)
        },
        coefficients={f: round(c, 2) for f, c in trained.model.coefficients().items()},
    )


def _evaluate() -> EvaluateStation:
    ref = reference()
    linear = ref.trained.model
    predicted = linear.predict(ref.x_test)
    picked = _sample(len(ref.y_test), seed=2)
    return EvaluateStation(
        test_rows=len(ref.y_test),
        model=_scores(model.evaluate(linear, ref.x_test, ref.y_test)),
        baseline=_scores(model.baseline_scores(ref.y_train, ref.y_test)),
        residuals=_histogram(predicted - ref.y_test),
        predicted_vs_actual=[
            Point(x=float(ref.y_test[i]), y=round(float(predicted[i]), 2)) for i in picked
        ],
    )


def _predict() -> PredictStation:
    ref = reference()
    linear = ref.trained.model
    examples = []
    for example in EXAMPLES:
        explanation = linear.explain(example.features)
        examples.append(
            ExamplePrediction(
                slug=example.slug,
                title=example.title,
                description=example.description,
                features=example.features,
                price=round(explanation.price, 2),
                contributions={k: round(v, 2) for k, v in explanation.contributions.items()},
            )
        )
    return PredictStation(
        baseline=round(linear.baseline, 2),
        ranges=[
            FeatureRange(
                name=name,
                label=_label(name)[0],
                unit=_label(name)[1],
                min=round(float(ref.table[name].min()), 4),
                max=round(float(ref.table[name].max()), 4),
            )
            for name in FEATURES
        ],
        examples=examples,
    )


BUILDERS: dict[str, Callable[[], StationData]] = {
    "data": _data,
    "clean": _clean,
    "features": _features,
    "train": _train,
    "evaluate": _evaluate,
    "predict": _predict,
}


@cache
def station_data(slug: str) -> StationData | None:
    builder = BUILDERS.get(slug)
    return None if builder is None else builder()
