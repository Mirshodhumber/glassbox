import numpy as np
import pytest

from glassbox_api.journeys.house_prices import dataset
from glassbox_api.journeys.house_prices.dataset import FEATURES, RAW_COLUMNS, TARGET


@pytest.fixture(scope="module")
def raw() -> dataset.Table:
    return dataset.load_raw()


def test_raw_has_all_rows_and_columns(raw: dataset.Table) -> None:
    assert tuple(raw) == RAW_COLUMNS
    assert all(len(values) == 20_640 for values in raw.values())
    assert raw["median_house_value"][0] == 452_600
    assert raw["median_income"][0] == pytest.approx(8.3252)


def test_cleaning_removes_capped_prices_and_chains_counts(raw: dataset.Table) -> None:
    result = dataset.clean(raw)
    assert result.table[TARGET].max() < dataset.PRICE_CAP
    assert result.steps[0].rows_before == 20_640
    for before, after in zip(result.steps, result.steps[1:], strict=False):
        assert before.rows_after == after.rows_before
    assert result.steps[-1].rows_after == len(result.table[TARGET])
    assert all(step.rows_after <= step.rows_before for step in result.steps)
    assert result.steps[0].rows_after < 20_640  # capped prices exist in the raw data


def test_clean_records_which_rows_each_rule_removed(raw: dataset.Table) -> None:
    result = dataset.clean(raw)
    assert list(result.removed) == [step.name for step in result.steps]
    for step in result.steps:
        assert len(result.removed[step.name]) == step.rows_before - step.rows_after
    removed = np.concatenate(list(result.removed.values()))
    assert len(np.unique(removed)) == len(removed)
    assert set(removed).isdisjoint(result.kept)
    assert len(removed) + len(result.kept) == 20_640
    assert np.array_equal(result.table[TARGET], raw[TARGET][result.kept])
    assert (raw[TARGET][result.removed["drop_capped_prices"]] >= dataset.PRICE_CAP).all()


def test_engineered_ratios_match_hand_computed_values(raw: dataset.Table) -> None:
    table = dataset.engineer(raw)
    assert table["rooms_per_household"][0] == pytest.approx(880 / 126)
    assert table["bedrooms_per_room"][0] == pytest.approx(129 / 880)
    assert table["people_per_household"][0] == pytest.approx(322 / 126)
    assert set(FEATURES) <= set(table)


def test_split_is_disjoint_complete_and_repeatable() -> None:
    train, test = dataset.split(1_000, test_fraction=0.2, seed=7)
    assert len(test) == 200
    assert set(train).isdisjoint(test)
    assert sorted([*train, *test]) == list(range(1_000))
    again_train, _ = dataset.split(1_000, test_fraction=0.2, seed=7)
    assert np.array_equal(train, again_train)


def test_matrix_stacks_features_in_order(raw: dataset.Table) -> None:
    table = dataset.engineer(raw)
    x = dataset.matrix(table, FEATURES)
    assert x.shape == (20_640, len(FEATURES))
    assert x[0, 0] == table[FEATURES[0]][0]
