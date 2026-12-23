"""The trained model as one file a browser can run, and the answers its copy must reproduce.

The home page runs the model on the visitor's own computer, so it needs no server and no waiting.
Weights are stored at half precision, which keeps the file near 450 KB. That moves a chance by less
than 0.0003; the website's tests compare its engine with ``reference_file`` to prove it.
"""

import base64
import json
from pathlib import Path
from typing import Any

import numpy as np

from glassbox_api.journeys.language_model import artifacts
from glassbox_api.journeys.language_model.engine import generate, multiply_adds, part_keys

DATA = Path(__file__).parent / "data"

REFERENCE_TEXTS = (
    "Once upon a time",
    "Lily was scared. Her mom gave her a big",
    "Tim was sad because his",
    "The dog barked! \U0001f600 7 times",
)
REFERENCE_PIECES = 12  # how many pieces each reference text is continued by


def model_file() -> bytes:
    """Weights, word pieces and the samples saved during training."""
    trained = artifacts.load(DATA)
    tensors: dict[str, dict[str, Any]] = {}
    packed = b""
    at = 0
    for name, values in trained.params.items():
        tensors[name] = {"shape": list(values.shape), "at": at}
        packed += values.astype("<f2").tobytes()
        at += values.size
    checkpoints = trained.training["checkpoints"]
    content = {
        "weights": at,
        "tensors": tensors,
        "merges": [list(pair) for pair in trained.tok.merges],
        "learningPrompt": checkpoints[0]["samples"][0]["prompt"],
        "learning": [
            {
                "step": c["step"],
                "loss": round(c["validation_loss"], 2),
                "text": c["samples"][0]["text"],
            }
            for c in checkpoints
        ],
        "float16": base64.b64encode(packed).decode("ascii"),
    }
    return json.dumps(content, separators=(",", ":")).encode()


def reference_file() -> bytes:
    """What this model answers for a few texts: pieces, next chances, looks and its own writing."""
    trained = artifacts.load(DATA)
    texts = []
    for text in REFERENCE_TEXTS:
        run = generate(trained.params, trained.cfg, trained.tok, text, REFERENCE_PIECES, 0.0, None)
        first = run.steps[0]
        heads = [part.heads for part in first.parts if part.heads is not None]
        texts.append(
            {
                "text": text,
                "pieces": run.prompt,
                "writes": [step.picked.id for step in run.steps],
                "chances": [[c.id, round(c.probability, 6)] for c in first.top],
                "looks": [np.round(h, 6).tolist() for h in heads],
            }
        )
    counts = {
        str(n): sum(multiply_adds(trained.cfg, part, n) for part in part_keys(trained.cfg))
        for n in (1, 10, 40, 64)
    }
    return json.dumps({"texts": texts, "multiplications": counts}, indent=1).encode()
