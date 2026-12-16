"""The California housing data: load it, clean it, and derive the features the model uses.

Each row is one census block group (a neighbourhood of roughly 600 to 3,000 people) from the 1990 US
Census, so prices are neighbourhood *medians*, not single sales. Pure functions on numpy columns —
the live training run and the station pages call the same code.
"""

from dataclasses import dataclass
from functools import cache
from pathlib import Path

import numpy as np
from numpy.typing import NDArray

Table = dict[str, NDArray[np.float64]]

DATA_FILE = Path(__file__).parent / "data" / "california_housing.csv"
RAW_COLUMNS = (
    "longitude",
    "latitude",
    "house_age",
    "total_rooms",
    "total_bedrooms",
    "population",
    "households",
    "median_income",
    "median_house_value",
)
TARGET = "median_house_value"
FEATURES = (
    "median_income",
    "house_age",
    "rooms_per_household",
    "bedrooms_per_room",
    "people_per_household",
    "latitude",
    "longitude",
)
PRICE_CAP = 500_001.0  # the census topcoded values at this number: the true price is unknown
MAX_ROOMS_PER_HOUSEHOLD = 20.0
MAX_PEOPLE_PER_HOUSEHOLD = 10.0


@dataclass(frozen=True)
class CleaningStep:
    name: str
    description: str
    rows_before: int
    rows_after: int


@dataclass(frozen=True)
class CleanResult:
    table: Table
    steps: list[CleaningStep]
    kept: NDArray[np.intp]  # raw row indices that survived every rule
    removed: dict[str, NDArray[np.intp]]  # raw row indices each rule dropped, in rule order


@cache
def _load() -> NDArray[np.float64]:
    data = np.loadtxt(DATA_FILE, delimiter=",", skiprows=1, dtype=np.float64)
    data.setflags(write=False)
    return data


def load_raw() -> Table:
    """All 20,640 rows, one numpy column per field (read-only)."""
    data = _load()
    return {name: data[:, i] for i, name in enumerate(RAW_COLUMNS)}


def _filter(table: Table, keep: NDArray[np.bool_]) -> Table:
    return {name: values[keep] for name, values in table.items()}


def clean(raw: Table) -> CleanResult:
    """Drop rows whose values are censored or implausible, recording what each rule removed."""
    steps: list[CleaningStep] = []
    removed: dict[str, NDArray[np.intp]] = {}
    table = raw
    rows = np.arange(len(raw[TARGET]))

    def apply(name: str, description: str, keep: NDArray[np.bool_]) -> None:
        nonlocal table, rows
        before = len(table[TARGET])
        table = _filter(table, keep)
        removed[name], rows = rows[~keep], rows[keep]
        steps.append(CleaningStep(name, description, before, len(table[TARGET])))

    apply(
        "drop_capped_prices",
        "The census recorded every price above $500,000 as $500,001, so the real value is "
        "unknown. Training on them would teach the model a ceiling that isn't real.",
        raw[TARGET] < PRICE_CAP,
    )
    rooms = table["total_rooms"] / table["households"]
    apply(
        "drop_implausible_rooms",
        f"Neighbourhoods averaging more than {MAX_ROOMS_PER_HOUSEHOLD:.0f} rooms per household "
        "are mostly holiday homes or data errors, not typical housing.",
        rooms <= MAX_ROOMS_PER_HOUSEHOLD,
    )
    people = table["population"] / table["households"]
    apply(
        "drop_implausible_occupancy",
        f"More than {MAX_PEOPLE_PER_HOUSEHOLD:.0f} people per household usually means "
        "dormitories, prisons or barracks counted as households.",
        people <= MAX_PEOPLE_PER_HOUSEHOLD,
    )
    return CleanResult(table=table, steps=steps, kept=rows, removed=removed)


def engineer(table: Table) -> Table:
    """Add per-household ratios: totals depend on how big a block group is, ratios don't."""
    return {
        **table,
        "rooms_per_household": table["total_rooms"] / table["households"],
        "bedrooms_per_room": table["total_bedrooms"] / table["total_rooms"],
        "people_per_household": table["population"] / table["households"],
    }


def matrix(table: Table, columns: tuple[str, ...]) -> NDArray[np.float64]:
    return np.column_stack([table[c] for c in columns])


def split(n: int, test_fraction: float, seed: int) -> tuple[NDArray[np.intp], NDArray[np.intp]]:
    """Shuffle row indices with a seed and cut off ``test_fraction`` of them for testing."""
    order = np.random.default_rng(seed).permutation(n)
    cut = n - round(n * test_fraction)
    return order[:cut], order[cut:]
