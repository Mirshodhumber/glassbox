"""Every station payload, from every journey, told apart by ``kind``."""

from typing import Annotated

from pydantic import Field

from glassbox_api.journeys.digit_models import (
    DigitsDataStation,
    DigitsEvaluateStation,
    DigitsNetworkStation,
    DigitsPredictStation,
    DigitsPrepareStation,
    DigitsTrainStation,
)
from glassbox_api.journeys.lm_models import (
    LmEngineStation,
    LmLearningStation,
    LmStoriesStation,
    LmTokensStation,
)
from glassbox_api.journeys.models import (
    CleanStation,
    DataStation,
    EvaluateStation,
    FeaturesStation,
    PredictStation,
    TrainStation,
)

StationData = Annotated[
    DataStation
    | CleanStation
    | FeaturesStation
    | TrainStation
    | EvaluateStation
    | PredictStation
    | DigitsDataStation
    | DigitsPrepareStation
    | DigitsNetworkStation
    | DigitsTrainStation
    | DigitsEvaluateStation
    | DigitsPredictStation
    | LmStoriesStation
    | LmTokensStation
    | LmLearningStation
    | LmEngineStation,
    Field(discriminator="kind"),
]
