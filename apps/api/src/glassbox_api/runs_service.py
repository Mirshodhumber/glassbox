import asyncio
import logging
import uuid
from collections.abc import Awaitable, Callable
from typing import Annotated, Literal

from pydantic import BaseModel, Field, JsonValue, RootModel

from glassbox_api.journeys.digits.pipeline import DigitsParams, run_digits
from glassbox_api.journeys.house_prices.pipeline import HousePricesParams, run_house_prices
from glassbox_api.tracing import RunHandle, RunKind, Tracer

logger = logging.getLogger(__name__)


class HousePricesRun(BaseModel):
    pipeline: Literal["house-prices"]
    params: HousePricesParams = Field(default_factory=HousePricesParams)


class DigitsRun(BaseModel):
    pipeline: Literal["digits"]
    params: DigitsParams = Field(default_factory=DigitsParams)


class StartRunRequest(
    RootModel[Annotated[HousePricesRun | DigitsRun, Field(discriminator="pipeline")]]
):
    """Which pipeline to run, with that pipeline's own settings."""


Runner = Callable[[RunHandle], Awaitable[dict[str, JsonValue]]]


def _plan(request: StartRunRequest) -> tuple[str, dict[str, JsonValue], Runner]:
    """The run's name, its recorded parameters, and how to execute it."""
    match request.root:
        case HousePricesRun(params=house):
            return (
                "Predict house prices · linear regression",
                house.model_dump(),
                lambda run: run_house_prices(run, house),
            )
        case DigitsRun(params=digits):
            return (
                "Read handwritten digits · small CNN",
                digits.model_dump(),
                lambda run: run_digits(run, digits),
            )


class TooManyActiveRunsError(Exception):
    pass


class RunsService:
    """Starts pipelines in the background and caps how many run at once."""

    def __init__(self, tracer: Tracer, max_active_runs: int) -> None:
        self._tracer = tracer
        self._max_active = max_active_runs
        self._tasks: dict[str, asyncio.Task[None]] = {}

    async def start(self, request: StartRunRequest) -> str:
        if len(self._tasks) >= self._max_active:
            raise TooManyActiveRunsError
        run_id = uuid.uuid4().hex
        started = asyncio.Event()
        task = asyncio.create_task(self._execute(run_id, request, started))
        self._tasks[run_id] = task
        task.add_done_callback(lambda _: self._tasks.pop(run_id, None))
        await started.wait()
        return run_id

    async def _execute(self, run_id: str, request: StartRunRequest, started: asyncio.Event) -> None:
        name, params, runner = _plan(request)
        try:
            async with self._tracer.run(RunKind.TRAIN, name, params=params, run_id=run_id) as run:
                started.set()
                run.set_result(await runner(run))
        except Exception:
            logger.exception("Run %s failed", run_id)  # already recorded on the run as an error
        finally:
            started.set()

    async def shutdown(self) -> None:
        tasks = list(self._tasks.values())
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
