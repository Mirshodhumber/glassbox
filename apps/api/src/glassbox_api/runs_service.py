import asyncio
import logging
import uuid
from typing import Literal

from pydantic import BaseModel, Field

from glassbox_api.pipelines.linear_regression import LinearRegressionParams, run_linear_regression
from glassbox_api.tracing import RunKind, Tracer

logger = logging.getLogger(__name__)


class StartRunRequest(BaseModel):
    pipeline: Literal["linear-regression"]
    params: LinearRegressionParams = Field(default_factory=LinearRegressionParams)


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
        try:
            async with self._tracer.run(
                RunKind.TRAIN,
                "Predict house prices · linear regression",
                params=request.params.model_dump(),
                run_id=run_id,
            ) as run:
                started.set()
                run.set_result(await run_linear_regression(run, request.params))
        except Exception:
            logger.exception("Run %s failed", run_id)  # already recorded on the run as an error
        finally:
            started.set()

    async def shutdown(self) -> None:
        tasks = list(self._tasks.values())
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
