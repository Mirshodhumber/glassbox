"""How many drawings come out: a rough judge of the finished pictures.

For each number of stops, 100 drawings (ten per word, each from its own static) are drawn. One
counts when two things are true:

* the handwriting machine from the digits journey reads it as the number that was asked for, and
* it has no more ink than the most heavily inked of the 6,000 real handwritten numbers.

The second test is there because a picture still full of static can fool the reader: half its
squares are dark, and the reader finds the number's shape among them. A person sees only static.
"""

from functools import partial

import numpy as np

from glassbox_api.journeys.digits import dataset
from glassbox_api.journeys.digits import model as digit_model
from glassbox_api.journeys.digits.reference import reference
from glassbox_api.journeys.pictures.model import Config, Params
from glassbox_api.journeys.pictures.random import Static
from glassbox_api.journeys.pictures.recipes import Recipe, draw, network

STOPS = (1, 2, 4, 8, 16, 32, 64)
PUSH = 3.0
PER_WORD = 10


def most_ink() -> float:
    """The largest share of inked squares (darker than half) in any training digit."""
    digits = dataset.load().x_train
    return float((digits > 127).reshape(len(digits), -1).mean(1).max())


def readable(recipe: Recipe, params: Params, cfg: Config) -> dict[str, object]:
    net = network(params, cfg)
    reader = reference().network
    limit = most_ink()
    right = []
    for stops in STOPS:
        ink, words = [], []
        for word in range(10):
            for n in range(PER_WORD):
                fresh = partial(Static(10_000 + 100 * word + n).picture, cfg.pixels)
                done = draw(recipe, net, fresh(), word, PUSH, stops, fresh)[-1]
                ink.append(
                    np.round((done.picture + 1.0) * 127.5)
                    .astype(np.uint8)
                    .reshape(cfg.side, cfg.side)
                )
                words.append(word)
        pictures = np.stack(ink)
        read = digit_model.forward(reader, dataset.scale(pictures)).probabilities.argmax(1)
        inked = (pictures > 127).reshape(len(pictures), -1).mean(1)
        right.append(int(((read == np.array(words)) & (inked <= limit)).sum()))
    return {"push": PUSH, "stops": list(STOPS), "right": right, "mostInk": round(limit, 4)}
