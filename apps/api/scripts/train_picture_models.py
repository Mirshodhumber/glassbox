"""Train the picture machine's two models, one per recipe, and save them with the code.

    cd apps/api && uv run python scripts/train_picture_models.py

About 6 minutes for both on a 4-core machine. Afterwards, run export_browser_model.py so the
website gets the new weights; a test fails until you do.
"""

import sys
from concurrent.futures import ProcessPoolExecutor

from glassbox_api.journeys.pictures import artifacts
from glassbox_api.journeys.pictures.judge import readable
from glassbox_api.journeys.pictures.model import Config
from glassbox_api.journeys.pictures.recipes import RECIPES, Recipe
from glassbox_api.journeys.pictures.train import TrainSettings, train


def one(recipe: Recipe) -> str:
    cfg = Config()
    result = train(recipe, cfg, TrainSettings(), on_log=lambda m: print(m, flush=True))
    artifacts.save(artifacts.DATA, recipe, cfg, result, readable(recipe, result.params, cfg))
    loss = result.checkpoints[-1].test_loss
    return f"{recipe}: {result.seconds / 60:.1f} minutes, test loss {loss:.4f}"


def main(recipes: list[str]) -> None:
    chosen = [r for r in RECIPES if not recipes or r in recipes]
    with ProcessPoolExecutor(len(chosen)) as pool:
        for line in pool.map(one, chosen):
            print(line)


if __name__ == "__main__":
    main(sys.argv[1:])
