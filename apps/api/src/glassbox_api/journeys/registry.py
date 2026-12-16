"""Every journey Glassbox offers. Journeys are content shipped with the code, not database rows."""

from collections.abc import Callable
from dataclasses import dataclass

from glassbox_api.journeys.house_prices import stations as house_prices
from glassbox_api.journeys.house_prices.reference import reference
from glassbox_api.journeys.models import DatasetInfo, Journey, JourneySummary, StationData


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
}


def summaries() -> list[JourneySummary]:
    return [
        JourneySummary.model_validate(
            entry.journey.model_dump(include=set(JourneySummary.model_fields))
        )
        for entry in JOURNEYS.values()
    ]
