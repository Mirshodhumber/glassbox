"""The reference model: trained once per process with the default settings.

Station pages and the prediction endpoint use it, so they never wait on a training run. It is built
by the same functions as a live run with default parameters, so the two always agree.
"""

from dataclasses import dataclass
from functools import cache

from glassbox_api.journeys.house_prices import dataset, model
from glassbox_api.journeys.house_prices.dataset import FEATURES, TARGET
from glassbox_api.journeys.house_prices.pipeline import TEST_FRACTION, HousePricesParams


@dataclass(frozen=True)
class Reference:
    params: HousePricesParams
    raw: dataset.Table
    cleaned: dataset.CleanResult
    table: dataset.Table  # cleaned + engineered features
    x_train: model.Array
    y_train: model.Array
    x_test: model.Array
    y_test: model.Array
    trained: model.TrainResult


@cache
def reference() -> Reference:
    params = HousePricesParams()
    raw = dataset.load_raw()
    cleaned = dataset.clean(raw)
    table = dataset.engineer(cleaned.table)
    x, y = dataset.matrix(table, FEATURES), table[TARGET]
    train_idx, test_idx = dataset.split(len(y), TEST_FRACTION, params.seed)
    x_train, y_train, x_test, y_test = x[train_idx], y[train_idx], x[test_idx], y[test_idx]
    trained = model.train(
        x_train, y_train, x_test, y_test, FEATURES, params.epochs, params.learning_rate
    )
    return Reference(params, raw, cleaned, table, x_train, y_train, x_test, y_test, trained)
