"""Train the token engine once and write the three files Glassbox ships with.

Trains the tokenizer on the training stories, then the transformer, then saves tokenizer.json,
weights.npz and training.json next to the stories. A quick benchmark first picks the number of
steps (at most 6,000) that fits in about 45 minutes on this machine, and prints it; ``--steps``
sets it instead.

    uv run python scripts/train_token_engine.py [--steps 6000]
"""

import argparse
import hashlib
import sys
import time

import numpy as np

from glassbox_api.journeys.language_model import artifacts
from glassbox_api.journeys.language_model.corpus import DATA_DIR, DATA_FILE, load_stories
from glassbox_api.journeys.language_model.model import Adam, Config, init_params, loss_and_grads
from glassbox_api.journeys.language_model.tokenizer import train_tokenizer
from glassbox_api.journeys.language_model.train import TrainSettings, eval_windows, train

MAX_STEPS = 6000
BUDGET_SECONDS = 45 * 60


def say(message: str) -> None:
    print(message, flush=True)


def seconds_per_step(cfg: Config, tokens: np.ndarray, batch: int) -> float:
    params = init_params(cfg, seed=0)
    opt = Adam(params, 1e-3)
    windows = eval_windows(tokens, cfg, batch, seed=0)
    for _ in range(3):
        opt.step(loss_and_grads(params, cfg, windows)[1])
    started = time.perf_counter()
    for _ in range(20):
        opt.step(loss_and_grads(params, cfg, windows)[1])
    return (time.perf_counter() - started) / 20


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--steps", type=int, help="train exactly this many steps")
    args = parser.parse_args()
    stories = load_stories()
    started = time.perf_counter()
    tok = train_tokenizer(stories.train)
    say(f"tokenizer: {len(tok.merges)} merges in {time.perf_counter() - started:.1f} s")
    train_ids = tok.encode_stories(stories.train)
    val_ids = tok.encode_stories(stories.validation)
    say(f"tokens: {len(train_ids):,} training, {len(val_ids):,} validation")

    cfg = Config()
    defaults = TrainSettings()
    if args.steps:
        steps = args.steps
    else:
        per_step = seconds_per_step(cfg, train_ids, defaults.batch)
        steps = min(MAX_STEPS, int(BUDGET_SECONDS / (per_step * 1.1)) // 100 * 100)
        say(f"benchmark: {per_step * 1000:.0f} ms per step")
    settings = TrainSettings(
        steps=steps, checkpoints=tuple(c for c in defaults.checkpoints if c < steps)
    )
    say(f"training for {steps} steps")

    result = train(tok, train_ids, val_ids, cfg, settings, on_log=say)
    digest = hashlib.sha256(DATA_FILE.read_bytes()).hexdigest()
    artifacts.save(DATA_DIR, tok, result.params, cfg, result, digest)
    final = result.checkpoints[-1]
    say(f"done in {result.seconds / 60:.1f} min: validation loss {final.validation_loss:.4f}")
    for sample in final.samples:
        say(f"  {sample.prompt!r} -> {sample.text!r}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
