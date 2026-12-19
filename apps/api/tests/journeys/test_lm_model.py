import numpy as np
import pytest

from glassbox_api.journeys.language_model.model import (
    Adam,
    Config,
    Params,
    count_weights,
    forward,
    init_params,
    loss_and_grads,
)

TINY = Config(vocab=11, context=6, width=8, layers=2, heads=2, hidden=16)


def numerical_grad(p: Params, name: str, idx: tuple[int, ...], ids: np.ndarray) -> float:
    h = 1e-5
    old = p[name][idx]
    p[name][idx] = old + h
    up, _ = loss_and_grads(p, TINY, ids)
    p[name][idx] = old - h
    down, _ = loss_and_grads(p, TINY, ids)
    p[name][idx] = old
    return (up - down) / (2 * h)


def sample_indices(a: np.ndarray, n: int, seed: int) -> list[tuple[int, ...]]:
    rng = np.random.default_rng(seed)
    return [tuple(int(rng.integers(0, s)) for s in a.shape) for _ in range(n)]


def test_full_size_model_has_exactly_168576_weights() -> None:
    p = init_params(Config(), seed=0)
    assert count_weights(p) == 168_576
    assert all(v.dtype == np.float32 for v in p.values())


def test_gradients_match_numerical_estimates() -> None:
    p = init_params(TINY, seed=1, dtype=np.float64)
    for k in p:  # move norms off their defaults so their gradients are tested too
        if k.endswith(("_g", "_b")):
            p[k] += np.random.default_rng(5).normal(0, 0.1, p[k].shape)
    ids = np.random.default_rng(2).integers(0, 11, (2, 7))
    _, grads = loss_and_grads(p, TINY, ids)
    assert set(grads) == set(p)
    for name in p:
        for idx in sample_indices(p[name], 3, seed=3):
            assert numerical_grad(p, name, idx, ids) == pytest.approx(
                grads[name][idx], rel=1e-4, abs=1e-7
            ), name


def test_later_tokens_never_change_earlier_outputs() -> None:
    p = init_params(TINY, seed=1)
    a = np.array([[1, 2, 3, 4, 5, 6]])
    b = a.copy()
    b[0, 4:] = [9, 10]
    assert np.allclose(forward(p, TINY, a)[0][0, :4], forward(p, TINY, b)[0][0, :4])


def test_memorises_one_sentence() -> None:
    p = init_params(TINY, seed=4)
    opt = Adam(p, lr=1e-2)
    ids = np.array([[1, 2, 3, 4, 5, 6, 7]])
    loss = float("inf")
    for _ in range(300):
        loss, g = loss_and_grads(p, TINY, ids)
        opt.step(g, lr=1e-2)
    assert loss < 0.05
