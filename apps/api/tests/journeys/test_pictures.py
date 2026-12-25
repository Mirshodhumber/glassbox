"""The picture machine: its network, its two recipes, its static, and the copy the website runs."""

import json
from functools import partial
from itertools import pairwise
from pathlib import Path

import numpy as np
import pytest

from glassbox_api.journeys.pictures import artifacts, browser
from glassbox_api.journeys.pictures.model import (
    NO_WORD,
    Config,
    Params,
    count_weights,
    forward,
    init_params,
    loss_and_grads,
)
from glassbox_api.journeys.pictures.random import Static
from glassbox_api.journeys.pictures.recipes import (
    KEPT,
    RECIPES,
    Recipe,
    draw,
    network,
    spoil,
    timeline,
)
from glassbox_api.journeys.pictures.train import TrainSettings, train

from .test_lesson_files import differences

TINY = Config(side=4, width=8, blocks=2, clock=6)
WEB = Path(__file__).parents[3] / "web"


def test_full_size_network_has_734992_weights() -> None:
    assert count_weights(init_params(Config(), seed=0)) == 734_992


def test_gradients_match_numerical_estimates() -> None:
    rng = np.random.default_rng(0)
    p: Params = {k: v.astype(np.float64) for k, v in init_params(TINY, 1).items()}
    p["pass_through"] = rng.standard_normal(p["pass_through"].shape)  # starts at zero otherwise
    x = rng.standard_normal((3, TINY.pixels))
    times, words = rng.random(3), np.array([1, NO_WORD, 1])
    target = rng.standard_normal((3, TINY.pixels))
    _, grads = loss_and_grads(p, TINY, x, times, words, target)
    for name, values in p.items():
        for _ in range(3):
            idx = tuple(int(rng.integers(0, s)) for s in values.shape)
            old = values[idx]
            values[idx] = old + 1e-6
            up, _ = loss_and_grads(p, TINY, x, times, words, target)
            values[idx] = old - 1e-6
            down, _ = loss_and_grads(p, TINY, x, times, words, target)
            values[idx] = old
            assert grads[name][idx] == pytest.approx((up - down) / 2e-6, rel=1e-4, abs=1e-9), name


def test_the_static_matches_the_websites_generator() -> None:
    s = Static(42)
    # The same three numbers the TypeScript copy gives in apps/web/src/lib/pictures/engine.test.ts.
    assert [s.even(), s.even(), s.even()] == [
        0.6011037519201636,
        0.44829055899754167,
        0.8524657934904099,
    ]
    dots = Static(1).picture(20_000)
    assert abs(dots.mean()) < 0.03
    assert abs(dots.std() - 1) < 0.03


def test_spoiling_goes_from_the_picture_to_static() -> None:
    clean = np.full((1, 4), 0.5)
    noise = np.full((1, 4), -2.0)
    nearly, _ = spoil("2024", clean, noise, np.array([0.0]))
    gone, target = spoil("2024", clean, noise, np.array([1.0]))
    assert np.allclose(nearly, clean)
    assert np.allclose(gone, noise)
    assert np.allclose(target, noise - clean)
    spoiled, target = spoil("2020", clean, noise, np.array([1.0]))
    assert np.allclose(target, noise)
    assert np.allclose(spoiled, np.sqrt(KEPT[-1]) * clean + np.sqrt(1 - KEPT[-1]) * noise)
    assert KEPT[-1] < 1e-4  # after 1,000 steps almost none of the picture is left


@pytest.mark.parametrize("recipe", RECIPES)
@pytest.mark.parametrize("stops", [1, 2, 3, 20])
def test_drawing_stops_count_down_and_ends_on_paper_or_ink(recipe: Recipe, stops: int) -> None:
    times = timeline(recipe, stops)
    assert len(times) == stops
    assert times[0] == 1.0
    assert all(a > b > 0 for a, b in pairwise(times))
    p = init_params(TINY, 3)
    fresh = partial(Static(5).picture, TINY.pixels)
    moments = draw(recipe, network(p, TINY), fresh(), 2, 3.0, stops, fresh)
    assert len(moments) == stops + 1
    assert moments[-1].time == 0.0
    assert np.all(np.abs(moments[-1].picture) <= 1.0)


def test_no_words_and_a_push_of_zero_draw_the_same() -> None:
    p = init_params(TINY, 4)
    net = network(p, TINY)
    pictures = []
    for word, push in ((NO_WORD, 1.0), (3, 0.0)):
        fresh = partial(Static(8).picture, TINY.pixels)
        pictures.append(draw("2024", net, fresh(), word, push, 5, fresh)[-1].picture)
    assert np.array_equal(pictures[0], pictures[1])


def test_a_short_training_run_learns_and_keeps_checkpoints() -> None:
    cfg = Config(width=16, blocks=1, clock=8)
    s = TrainSettings(rounds=60, batch=16, warmup=5, checkpoints=(0, 30))
    result = train("2024", cfg, s)
    assert [c.round for c in result.checkpoints] == [0, 30, 60]
    assert result.checkpoints[-1].test_loss < result.checkpoints[0].test_loss
    assert all(len(d) == cfg.pixels for d in result.checkpoints[-1].drawings)


@pytest.mark.parametrize("recipe", RECIPES)
def test_the_trained_models_draw_digits(recipe: Recipe) -> None:
    t = artifacts.trained(recipe)
    assert t.training["weights"] == count_weights(t.params) == 734_992
    readable = t.training["readable"]
    assert readable["right"][-1] >= 95  # with plenty of stops, nearly every drawing comes out
    out, _ = forward(t.params, t.cfg, np.zeros((1, t.cfg.pixels)), np.array([0.5]), np.array([7]))
    assert np.isfinite(out).all()


def test_the_newer_recipe_needs_fewer_stops() -> None:
    older = artifacts.trained("2020").training["readable"]
    newer = artifacts.trained("2024").training["readable"]
    assert older["stops"][0] == newer["stops"][0] == 1
    assert newer["right"][0] > older["right"][0] + 50


@pytest.mark.parametrize("name", sorted(browser.files()))
def test_the_websites_copies_are_current(name: str) -> None:
    """To refresh them: ``uv run python scripts/export_browser_model.py ../web``"""
    committed = (WEB / name).read_bytes().strip()
    expected = browser.files()[name]
    if name.endswith("reference.json"):
        assert differences(json.loads(expected), json.loads(committed)) == []
    else:
        assert committed == expected
