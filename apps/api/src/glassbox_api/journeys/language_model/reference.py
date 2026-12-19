"""The trained model Glassbox ships: loaded once per process from the files beside the stories."""

from functools import cache

import numpy as np
import numpy.typing as npt

from glassbox_api.journeys.language_model import artifacts
from glassbox_api.journeys.language_model.corpus import DATA_DIR, load_stories


@cache
def reference() -> artifacts.Artifacts:
    return artifacts.load(DATA_DIR)


@cache
def train_tokens() -> npt.NDArray[np.uint16]:
    return reference().tok.encode_stories(load_stories().train)


@cache
def validation_tokens() -> npt.NDArray[np.uint16]:
    return reference().tok.encode_stories(load_stories().validation)
