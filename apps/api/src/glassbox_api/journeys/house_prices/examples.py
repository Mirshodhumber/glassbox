"""Ready-made neighbourhoods for trying the model. Values are in the dataset's own units:
income in tens of thousands of 1990 dollars, ages in years, ratios per household.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Example:
    slug: str
    title: str
    description: str
    features: dict[str, float]


EXAMPLES = (
    Example(
        slug="typical",
        title="A typical neighbourhood",
        description="Every value close to the median of the cleaned data.",
        features={
            "median_income": 3.5,
            "house_age": 29.0,
            "rooms_per_household": 5.2,
            "bedrooms_per_room": 0.2,
            "people_per_household": 2.8,
            "latitude": 34.26,
            "longitude": -118.49,
        },
    ),
    Example(
        slug="coastal-high-income",
        title="Coastal, high income",
        description="A wealthy Bay Area block group near the coast.",
        features={
            "median_income": 9.0,
            "house_age": 30.0,
            "rooms_per_household": 6.5,
            "bedrooms_per_room": 0.15,
            "people_per_household": 2.6,
            "latitude": 37.44,
            "longitude": -122.14,
        },
    ),
    Example(
        slug="inland-newer",
        title="Inland, newer homes",
        description="A Central Valley block group with recently built houses.",
        features={
            "median_income": 3.0,
            "house_age": 12.0,
            "rooms_per_household": 5.6,
            "bedrooms_per_room": 0.19,
            "people_per_household": 3.1,
            "latitude": 36.75,
            "longitude": -119.8,
        },
    ),
)
