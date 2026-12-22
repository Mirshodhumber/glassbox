"""Saving and loading a trained model: its tokenizer, its weights, and the record of its training.

tokenizer.json   the 767 merges, in the order they were learned
weights.npz      the 168,576 weights, as float32
training.json    the settings, the loss curve, the checkpoints and their samples, and the
                 SHA-256 of the stories it learned from
"""

import json
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import numpy as np

from glassbox_api.journeys.language_model.model import Config, Params, count_weights
from glassbox_api.journeys.language_model.tokenizer import Tokenizer
from glassbox_api.journeys.language_model.train import TrainResult

TOKENIZER = "tokenizer.json"
WEIGHTS = "weights.npz"
TRAINING = "training.json"


@dataclass(frozen=True)
class Artifacts:
    tok: Tokenizer
    params: Params
    cfg: Config
    training: dict[str, Any]


def save(
    directory: Path,
    tok: Tokenizer,
    params: Params,
    cfg: Config,
    result: TrainResult,
    data_sha256: str,
) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    (directory / TOKENIZER).write_text(json.dumps(tok.to_json()) + "\n", encoding="utf-8")
    arrays: dict[str, Any] = {k: v.astype(np.float32) for k, v in params.items()}
    np.savez_compressed(directory / WEIGHTS, **arrays)
    training = {
        "config": asdict(cfg),
        "settings": {**asdict(result.settings), "checkpoints": list(result.settings.checkpoints)},
        "weights": count_weights(params),
        "curve": [{"step": p.step, "train_loss": round(p.train_loss, 4)} for p in result.curve],
        "checkpoints": [asdict(c) for c in result.checkpoints],
        "seconds": round(result.seconds, 1),
        "tokens_seen": result.tokens_seen,
        "final_validation_loss": result.checkpoints[-1].validation_loss,
        "data_sha256": data_sha256,
    }
    (directory / TRAINING).write_text(json.dumps(training, indent=1) + "\n", encoding="utf-8")


def load(directory: Path) -> Artifacts:
    tok = Tokenizer.from_json(json.loads((directory / TOKENIZER).read_text(encoding="utf-8")))
    with np.load(directory / WEIGHTS) as npz:
        params = {k: npz[k] for k in npz.files}
    training = json.loads((directory / TRAINING).read_text(encoding="utf-8"))
    return Artifacts(tok, params, Config(**training["config"]), training)
