"""The data behind each station of Journey 1, computed from the reference model and cached."""

from collections.abc import Callable
from functools import cache

import numpy as np
from numpy.typing import NDArray

from glassbox_api.journeys.house_prices import dataset, model
from glassbox_api.journeys.house_prices.dataset import FEATURES, RAW_COLUMNS, TARGET
from glassbox_api.journeys.house_prices.examples import EXAMPLES
from glassbox_api.journeys.house_prices.reference import reference
from glassbox_api.journeys.models import (
    CleaningRule,
    CleanPoint,
    CleanStation,
    ColumnProfile,
    DataStation,
    EpochModel,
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
    StationSummary,
    TrainStation,
)
from glassbox_api.journeys.station_data import StationData

MAX_POINTS = 1_500
MAX_ROWS = 600  # rows that carry every feature, for the 3D scenes
REMOVED_PER_RULE = 200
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
        title="What it learned from",
        summary="20,640 California neighbourhoods, counted in the 1990 census.",
    ),
    StationSummary(
        slug="clean",
        order=2,
        title="Bad rows out",
        summary="Some rows would teach it something untrue. See which ones go, and why.",
    ),
    StationSummary(
        slug="features",
        order=3,
        title="Better clues",
        summary="Seven clues it can compare fairly from one neighbourhood to the next.",
    ),
    StationSummary(
        slug="train",
        order=4,
        title="How it learned",
        summary="It starts by guessing the average, then nudges seven numbers until it "
        "stops improving.",
    ),
    StationSummary(
        slug="evaluate",
        order=5,
        title="How far off it is",
        summary="Tested on neighbourhoods it never saw, and compared with just guessing "
        "the average.",
    ),
    StationSummary(
        slug="predict",
        order=6,
        title="Your turn",
        summary="Set the clues yourself and see what each one adds to the price or "
        "takes away.",
    ),
)


def _sample(n: int, k: int = MAX_POINTS, seed: int = 0) -> NDArray[np.intp]:
    if n <= k:
        return np.arange(n)
    return np.sort(np.random.default_rng(seed).choice(n, size=k, replace=False))


def _histogram(values: NDArray[np.float64], bins: int = BINS) -> Histogram:
    counts, edges = np.histogram(values, bins=bins)
    return Histogram(edges=[round(float(e), 4) for e in edges], counts=[int(c) for c in counts])


def _rows(
    table: dataset.Table, picked: NDArray[np.intp], columns: tuple[str, ...]
) -> list[dict[str, float]]:
    return [{c: round(float(table[c][i]), 6) for c in columns} for i in picked]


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
        points=_clean_points(ref.raw, ref.cleaned),
    )


def _clean_points(raw: dataset.Table, cleaned: dataset.CleanResult) -> list[CleanPoint]:
    """Every rule's removed rows, so each rule is visible, topped up with randomly kept rows."""
    shown: list[tuple[int, str | None]] = []
    for rule, rows in cleaned.removed.items():
        shown += [(int(rows[i]), rule) for i in _sample(len(rows), REMOVED_PER_RULE, seed=3)]
    kept = cleaned.kept[_sample(len(cleaned.kept), MAX_POINTS - len(shown), seed=4)]
    shown += [(int(i), None) for i in kept]
    return [
        CleanPoint(
            longitude=float(raw["longitude"][i]),
            latitude=float(raw["latitude"][i]),
            value=float(raw[TARGET][i]),
            removed_by=rule,
        )
        for i, rule in sorted(shown)
    ]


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
        rows=_rows(table, _sample(len(price), MAX_ROWS, seed=5), (*FEATURES, TARGET)),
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
        history=[
            EpochModel(
                epoch=h.epoch,
                baseline=round(snapshot.baseline, 2),
                coefficients={f: round(c, 4) for f, c in snapshot.coefficients().items()},
            )
            for h, snapshot in zip(trained.history, trained.snapshots, strict=True)
        ],
        feature_means={
            f: round(float(m), 6) for f, m in zip(FEATURES, trained.model.scaler.mean, strict=True)
        },
        rows=[
            {
                **{f: round(float(ref.x_train[i, j]), 6) for j, f in enumerate(FEATURES)},
                TARGET: float(ref.y_train[i]),
            }
            for i in _sample(len(ref.y_train), MAX_ROWS, seed=6)
        ],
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
        rows=[
            {
                **{f: round(float(ref.x_test[i, j]), 6) for j, f in enumerate(FEATURES)},
                TARGET: float(ref.y_test[i]),
                "predicted": round(float(predicted[i]), 2),
            }
            for i in _sample(len(ref.y_test), MAX_ROWS, seed=7)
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
