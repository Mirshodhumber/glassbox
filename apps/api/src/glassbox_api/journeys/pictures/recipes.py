"""Two ways to teach the same network to draw, and the way each one draws afterwards.

Both start every picture from static: 784 random numbers. Both learn the same way in outline: take a
real handwritten digit, spoil it with a known amount of static, and ask the network to undo it.
They differ in how the picture is spoiled and in what the network is asked to say.

* **2020** (Ho, Jain and Abbeel, *Denoising Diffusion Probabilistic Models*). 1,000 small steps of
  noise, from beta = 0.0001 to 0.02. The network names the static that was added. Drawing walks back
  down the steps, adding a little fresh static on each one.
* **2022 to 2024** (Lipman and others, *Flow Matching for Generative Modeling*; Liu and others,
  *Flow Straight and Fast*; used by Stable Diffusion 3 and FLUX.1). The spoiled picture is a
  straight blend of the digit and the static. The network names the direction from the digit to
  the static, and drawing walks straight back along it.

Words steer both the same way (Ho and Salimans, *Classifier-Free Diffusion Guidance*): the network
is asked twice, with the word and with no words, and the answer is pushed further in the direction
the word moved it.
"""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

import numpy as np
import numpy.typing as npt

from glassbox_api.journeys.pictures.model import NO_WORD, Array, Config, Params, forward

Recipe = Literal["2020", "2024"]
RECIPES: tuple[Recipe, ...] = ("2020", "2024")

STEPS_2020 = 1000
BETAS = np.linspace(1e-4, 0.02, STEPS_2020, dtype=np.float64)
KEPT = np.cumprod(1.0 - BETAS)
"""After step k, how much of the original picture's strength is left (squared)."""


def spoil(
    recipe: Recipe, clean: Array, noise: Array, times: npt.NDArray[np.float64]
) -> tuple[Array, Array]:
    """The spoiled pictures at each time in [0, 1], and what the network should answer for them."""
    if recipe == "2020":
        steps = np.clip(np.round(times * STEPS_2020).astype(np.int64), 1, STEPS_2020)
        kept = KEPT[steps - 1][:, None]
        spoiled = np.sqrt(kept) * clean + np.sqrt(1.0 - kept) * noise
        return spoiled.astype(np.float32), noise
    t = times[:, None]
    return ((1.0 - t) * clean + t * noise).astype(np.float32), (noise - clean).astype(np.float32)


def training_times(recipe: Recipe, rng: np.random.Generator, n: int) -> npt.NDArray[np.float64]:
    if recipe == "2020":
        return rng.integers(1, STEPS_2020 + 1, n).astype(np.float64) / STEPS_2020
    return rng.random(n)


Network = Callable[[Array, float, int], Array]
"""One picture, a time and a word in; the network's 784 answers out."""


def network(params: Params, cfg: Config) -> Network:
    def run(x: Array, time: float, word: int) -> Array:
        out, _ = forward(params, cfg, x[None, :], np.array([time]), np.array([word]))
        answer: Array = out[0]
        return answer

    return run


@dataclass(frozen=True)
class Moment:
    """One step of drawing: the time on the clock, the picture so far, and the finished picture the
    machine expects from here."""

    time: float
    picture: Array
    guess: Array


def guided(net: Network, x: Array, time: float, word: int, push: float) -> Array:
    """The answer for ``word``, pushed ``push`` times as far as the word moves it from no words."""
    if word == NO_WORD or push == 0.0:
        return net(x, time, NO_WORD)
    if push == 1.0:
        return net(x, time, word)
    plain = net(x, time, NO_WORD)
    return plain + push * (net(x, time, word) - plain)


def timeline(recipe: Recipe, steps: int) -> list[float]:
    """The times the machine stops at while drawing, from all static (1) down to none."""
    if recipe == "2020":
        spots = np.linspace(STEPS_2020, 1, steps)
        ks = list(
            dict.fromkeys(int(np.floor(k + 0.5)) for k in spots)
        )  # halves round up, as on the page
        return [k / STEPS_2020 for k in ks]
    return [1.0 - i / steps for i in range(steps)]


def draw(
    recipe: Recipe,
    net: Network,
    static: Array,
    word: int,
    push: float,
    steps: int,
    fresh: Callable[[], Array],
) -> list[Moment]:
    """Draw from ``static`` in ``steps`` stops. ``fresh`` gives new static, which only 2020 uses."""
    x = static
    moments: list[Moment] = []
    times = timeline(recipe, steps)
    for i, time in enumerate(times):
        answer = guided(net, x, time, word, push)
        if recipe == "2020":
            k = round(time * STEPS_2020)
            kept = KEPT[k - 1]
            before = KEPT[round(times[i + 1] * STEPS_2020) - 1] if i + 1 < len(times) else 1.0
            guess = np.clip((x - np.sqrt(1.0 - kept) * answer) / np.sqrt(kept), -1.0, 1.0)
            beta = 1.0 - kept / before
            towards_guess = np.sqrt(before) * beta / (1.0 - kept)
            towards_now = np.sqrt(1.0 - beta) * (1.0 - before) / (1.0 - kept)
            spread = np.sqrt(beta * (1.0 - before) / (1.0 - kept))
            moments.append(Moment(time, x, guess))
            x = towards_guess * guess + towards_now * x
            if i + 1 < len(times):
                x = x + spread * fresh()
        else:
            guess = np.clip(x - time * answer, -1.0, 1.0)
            moments.append(Moment(time, x, guess))
            following = times[i + 1] if i + 1 < len(times) else 0.0
            x = x - (time - following) * answer
    done = np.clip(x, -1.0, 1.0)
    moments.append(Moment(0.0, done, done))
    return moments
