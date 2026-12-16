import pytest

from glassbox_api.config import Settings


def test_cors_origins_accepts_comma_separated(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GLASSBOX_CORS_ORIGINS", "http://localhost:3010, https://glassbox.example")
    assert Settings().cors_origins == ["http://localhost:3010", "https://glassbox.example"]


def test_cors_origins_accepts_json_list(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GLASSBOX_CORS_ORIGINS", '["http://a.test", "http://b.test"]')
    assert Settings().cors_origins == ["http://a.test", "http://b.test"]


def test_cors_origins_default() -> None:
    assert Settings().cors_origins == ["http://localhost:3000"]
