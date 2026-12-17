import pytest

from glassbox_api.assistant.pricing import Usage, cost_usd


def test_sonnet_cost_counts_every_kind_of_token() -> None:
    usage = Usage(
        input_tokens=1_000_000,
        output_tokens=100_000,
        cache_read_tokens=500_000,
        cache_write_tokens=200_000,
    )
    # $2 in + $1 out + $0.05 cache reads + $0.50 cache writes
    assert cost_usd("claude-sonnet-5-5", usage) == pytest.approx(3.55)


def test_opus_costs_twice_sonnet() -> None:
    usage = Usage(input_tokens=10_000, output_tokens=2_000)
    assert cost_usd("claude-opus-5-5", usage) == pytest.approx(
        2 * cost_usd("claude-sonnet-5-5", usage)
    )


def test_an_unknown_model_is_never_free() -> None:
    usage = Usage(input_tokens=10_000, output_tokens=2_000)
    assert cost_usd("claude-something-new", usage) >= cost_usd("claude-opus-5-5", usage)


def test_usage_adds_up() -> None:
    total = Usage(input_tokens=1, output_tokens=2) + Usage(input_tokens=3, cache_read_tokens=4)
    assert total == Usage(
        input_tokens=4, output_tokens=2, cache_read_tokens=4, cache_write_tokens=0
    )
