"""Saving and loading the two trained picture models.

data/<recipe>/weights.npz    the weights, as float32
data/<recipe>/training.json  the settings, the checkpoints with their test loss and drawings, how
                             long training took, and how readable its finished drawings are
"""

import json
from dataclasses import asdict, dataclass
from functools import cache
from pathlib import Path
from typing import Any

import numpy as np

from glassbox_api.journeys.pictures.model import Config, Params, count_weights
from glassbox_api.journeys.pictures.recipes import Recipe
from glassbox_api.journeys.pictures.train import TrainResult

DATA = Path(__file__).parent / "data"
WEIGHTS = "weights.npz"
TRAINING = "training.json"


@dataclass(frozen=True)
class Trained:
    recipe: Recipe
    params: Params
    cfg: Config
    training: dict[str, Any]


def save(
    directory: Path, recipe: Recipe, cfg: Config, result: TrainResult, readable: dict[str, Any]
) -> None:
    folder = directory / recipe
    folder.mkdir(parents=True, exist_ok=True)
    arrays: dict[str, Any] = {k: v.astype(np.float32) for k, v in result.params.items()}
    np.savez_compressed(folder / WEIGHTS, **arrays)
    training = {
        "recipe": recipe,
        "config": asdict(cfg),
        "settings": {**asdict(result.settings), "checkpoints": list(result.settings.checkpoints)},
        "weights": count_weights(result.params),
        "checkpoints": [asdict(c) for c in result.checkpoints],
        "seconds": round(result.seconds, 1),
        "readable": readable,
    }
    (folder / TRAINING).write_text(
        json.dumps(training, separators=(",", ":")) + "\n", encoding="utf-8"
    )


def load(recipe: Recipe, directory: Path = DATA) -> Trained:
    folder = directory / recipe
    training = json.loads((folder / TRAINING).read_text(encoding="utf-8"))
    with np.load(folder / WEIGHTS) as data:
        params = {k: data[k].astype(np.float32) for k in data.files}
    return Trained(recipe, params, Config(**training["config"]), training)


@cache
def trained(recipe: Recipe) -> Trained:
    return load(recipe)
