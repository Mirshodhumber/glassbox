import asyncio
from typing import Any

from fastapi import APIRouter, HTTPException

from glassbox_api.journeys.models import Journey, JourneySummary
from glassbox_api.journeys.registry import JOURNEYS, JourneyEntry, summaries
from glassbox_api.journeys.station_data import StationData

router = APIRouter(prefix="/journeys", tags=["journeys"])

NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {"description": "Journey or station not found (problem details)"},
}


def _require(slug: str) -> JourneyEntry:
    entry = JOURNEYS.get(slug)
    if entry is None:
        raise HTTPException(status_code=404, detail="Journey not found")
    return entry


@router.get("", summary="All journeys")
async def list_journeys() -> list[JourneySummary]:
    return summaries()


@router.get("/{slug}", summary="A journey with its dataset and stations", responses=NOT_FOUND)
async def get_journey(slug: str) -> Journey:
    return _require(slug).journey


@router.get(
    "/{slug}/stations/{station}",
    summary="The data behind one station's visuals",
    responses=NOT_FOUND,
)
async def get_station(slug: str, station: str) -> StationData:
    entry = _require(slug)
    # The first request per process computes the payload (tens of milliseconds); later ones are
    # cached. Off the event loop so a cold start never stalls live streams.
    data = await asyncio.to_thread(entry.station_data, station)
    if data is None:
        raise HTTPException(status_code=404, detail="Station not found")
    return data
