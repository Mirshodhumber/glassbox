"""Every journey Glassbox offers. Journeys are content shipped with the code, not database rows."""

from collections.abc import Callable
from dataclasses import dataclass

from glassbox_api.journeys.digits import stations as digits
from glassbox_api.journeys.digits.reference import reference as digits_reference
from glassbox_api.journeys.house_prices import stations as house_prices
from glassbox_api.journeys.house_prices.reference import reference
from glassbox_api.journeys.language_model import stations as language_model
from glassbox_api.journeys.language_model.reference import reference as lm_reference
from glassbox_api.journeys.models import DatasetInfo, Journey, JourneySummary
from glassbox_api.journeys.station_data import StationData


@dataclass(frozen=True)
class JourneyEntry:
    journey: Journey
    station_data: Callable[[str], StationData | None]
    warm_up: Callable[[], object]


JOURNEYS: dict[str, JourneyEntry] = {
    "house-prices": JourneyEntry(
        journey=Journey(
            slug="house-prices",
            title="Predict house prices",
            summary=(
                "Follow one model from raw census data to an explained prediction: clean it, "
                "engineer features, train with gradient descent, and test it honestly."
            ),
            station_count=len(house_prices.STATIONS),
            dataset=DatasetInfo(
                name="California Housing",
                source="1990 US Census, via StatLib (Pace & Barry, 1997)",
                license="Public domain (US Census data)",
                url="https://www.dcc.fc.up.pt/~ltorgo/Regression/cal_housing.html",
                rows=20_640,
                row_meaning="One census block group: a neighbourhood of a few hundred homes.",
            ),
            stations=list(house_prices.STATIONS),
        ),
        station_data=house_prices.station_data,
        warm_up=reference,
    ),
    "digits": JourneyEntry(
        journey=Journey(
            slug="digits",
            title="Read handwritten digits",
            summary=(
                "Watch a small convolutional network learn to read handwriting: from a grid of "
                "ink levels, through filters that find strokes, to a digit you draw yourself."
            ),
            station_count=len(digits.STATIONS),
            dataset=DatasetInfo(
                name="MNIST (a balanced 7,000-image sample)",
                source="Y. LeCun, C. Cortes and C. J. C. Burges, The MNIST database",
                license="Creative Commons Attribution-Share Alike 3.0",
                url="https://yann.lecun.com/exdb/mnist/",
                rows=7_000,
                row_meaning="One handwritten digit: 28x28 greyscale pixels and the digit meant.",
            ),
            stations=list(digits.STATIONS),
        ),
        station_data=digits.station_data,
        warm_up=digits_reference,
    ),
    "language-model": JourneyEntry(
        journey=Journey(
            slug="language-model",
            title="How a language model writes",
            summary=(
                "Open up a tiny transformer trained on children's stories: see text become "
                "tokens, watch it learn, then follow every calculation that picks the next word."
            ),
            station_count=len(language_model.STATIONS),
            dataset=DatasetInfo(
                name="TinyStories (an 8,000-story sample)",
                source="R. Eldan and Y. Li, TinyStories (2023), arXiv:2305.07759",
                license="Community Data License Agreement, Sharing, version 1.0",
                url="https://huggingface.co/datasets/roneneldan/TinyStories",
                rows=8_000,
                row_meaning="One short story, written by GPT-4 using words a young child knows.",
            ),
            stations=list(language_model.STATIONS),
        ),
        station_data=language_model.station_data,
        warm_up=lm_reference,
    ),
}


def station_titles() -> dict[str, dict[str, str]]:
    """Every journey's station titles by slug, used to label the assistant's search corpus."""
    return {slug: {s.slug: s.title for s in e.journey.stations} for slug, e in JOURNEYS.items()}


def summaries() -> list[JourneySummary]:
    return [
        JourneySummary.model_validate(
            entry.journey.model_dump(include=set(JourneySummary.model_fields))
        )
        for entry in JOURNEYS.values()
    ]
