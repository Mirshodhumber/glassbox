from glassbox_api.tracing.preview import make_preview


def test_none_is_none() -> None:
    assert make_preview(None) is None


def test_small_value_round_trips() -> None:
    assert make_preview({"rows": 3, "cols": ["a", "b"]}) == '{"rows": 3, "cols": ["a", "b"]}'


def test_strings_are_not_quoted() -> None:
    assert make_preview("hello") == "hello"


def test_large_value_is_truncated() -> None:
    out = make_preview(list(range(10_000)))
    assert out is not None
    assert len(out) <= 500
    assert out.endswith("…")


def test_unserialisable_value_falls_back_to_str() -> None:
    out = make_preview({"obj": object()})
    assert out is not None and out.startswith('{"obj": "<object object')
