"""The two trained picture models as files a browser can run, and the drawings its copy must match.

Weights are stored at half precision. The reference drawings are made from those same rounded
weights, in full precision, so the page's engine can be held to them closely.
"""

import base64
import json
from functools import partial
from typing import Any

import numpy as np

from glassbox_api.journeys.digits import dataset
from glassbox_api.journeys.pictures.artifacts import trained
from glassbox_api.journeys.pictures.model import NO_WORD, Params
from glassbox_api.journeys.pictures.random import Static
from glassbox_api.journeys.pictures.recipes import RECIPES, Recipe, draw, network

REFERENCE_DRAWINGS: tuple[tuple[Recipe, int, int, float, int], ...] = (
    # recipe, seed, word, push, stops
    ("2024", 42, 7, 3.0, 8),
    ("2024", 5, NO_WORD, 1.0, 3),
    ("2020", 42, 7, 3.0, 8),
    ("2020", 9, 3, 0.0, 3),
    ("2020", 11, 2, 1.0, 1),
)


def examples() -> bytes:
    """The first training digit of each word, as ink levels."""
    digits = dataset.load()
    return b"".join(
        digits.x_train[int(np.argmax(digits.y_train == w))].astype(np.uint8).tobytes()
        for w in range(10)
    )


def model_file(recipe: Recipe) -> bytes:
    t = trained(recipe)
    tensors: dict[str, dict[str, Any]] = {}
    packed = b""
    at = 0
    for name, values in t.params.items():
        tensors[name] = {"shape": list(values.shape), "at": at}
        packed += values.astype("<f2").tobytes()
        at += values.size
    content = {
        "recipe": recipe,
        "weights": at,
        "config": t.training["config"],
        "tensors": tensors,
        "float16": base64.b64encode(packed).decode("ascii"),
        "learning": [
            {
                "round": c["round"],
                "loss": round(c["test_loss"], 4),
                "drawings": base64.b64encode(bytes(v for d in c["drawings"] for v in d)).decode(
                    "ascii"
                ),
            }
            for c in t.training["checkpoints"]
        ],
        "examples": base64.b64encode(examples()).decode("ascii"),
        "readable": t.training["readable"],
    }
    return json.dumps(content, separators=(",", ":")).encode()


def _rounded(recipe: Recipe) -> Params:
    return {k: v.astype("<f2").astype(np.float64) for k, v in trained(recipe).params.items()}


def _six(values: np.ndarray) -> list[float]:
    return [round(float(v), 6) for v in values]


def reference_file() -> bytes:
    cases = []
    for recipe, seed, word, push, stops in REFERENCE_DRAWINGS:
        t = trained(recipe)
        fresh = partial(Static(seed).picture, t.cfg.pixels)
        moments = draw(recipe, network(_rounded(recipe), t.cfg), fresh(), word, push, stops, fresh)
        cases.append(
            {
                "recipe": recipe,
                "seed": seed,
                "word": word,
                "push": push,
                "stops": stops,
                "times": [m.time for m in moments],
                "firstGuess": _six(moments[0].guess),
                "picture": _six(moments[-1].picture),
            }
        )
    answers = []
    for recipe in RECIPES:
        t = trained(recipe)
        x = Static(3).picture(t.cfg.pixels)
        answers.append(
            {
                "recipe": recipe,
                "time": 0.5,
                "word": 4,
                "answer": _six(network(_rounded(recipe), t.cfg)(x, 0.5, 4)),
            }
        )
    return json.dumps({"drawings": cases, "answers": answers}, indent=1).encode()


def files() -> dict[str, bytes]:
    """Each file the website needs, by its path inside apps/web."""
    out = {f"public/model/picture-{r}.json": model_file(r) for r in RECIPES}
    out["src/lib/pictures/reference.json"] = reference_file()
    return out
