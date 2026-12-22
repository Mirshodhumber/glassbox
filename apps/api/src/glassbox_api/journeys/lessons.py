"""Every journey and station as the JSON files the website serves.

A lesson's data only changes with the code, so the website carries it: the pages open at once, even
while a free API server is asleep. The API is asked only for live work.
"""

from collections.abc import Callable
from functools import partial

from pydantic import TypeAdapter

from glassbox_api.journeys.models import Journey
from glassbox_api.journeys.registry import JOURNEYS, JourneyEntry
from glassbox_api.journeys.station_data import StationData

_journey = TypeAdapter[Journey](Journey)
_station = TypeAdapter[StationData](StationData)


def _station_json(entry: JourneyEntry, station: str) -> bytes:
    data = entry.station_data(station)
    assert data is not None, f"no data for station {station}"
    return _station.dump_json(data)


def lesson_files() -> dict[str, Callable[[], bytes]]:
    """Each file's path, and how to build what the API would answer for it."""
    files: dict[str, Callable[[], bytes]] = {}
    for slug, entry in JOURNEYS.items():
        files[f"{slug}.json"] = partial(_journey.dump_json, entry.journey)
        for station in entry.journey.stations:
            files[f"{slug}/{station.slug}.json"] = partial(_station_json, entry, station.slug)
    return files
