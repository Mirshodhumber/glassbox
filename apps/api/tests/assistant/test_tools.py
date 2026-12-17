import json

import pytest
from pydantic import ValidationError

from glassbox_api.assistant.tools import TOOLS, ExplainInput, ToolError, station_facts


def test_every_tool_has_a_spec_claude_accepts() -> None:
    for name, tool in TOOLS.items():
        spec = tool.spec()
        assert spec["name"] == name
        assert spec["description"]
        assert spec["input_schema"]["type"] == "object"
        assert spec["eager_input_streaming"] is True


@pytest.mark.parametrize("station", ["data", "clean", "features", "train", "evaluate", "predict"])
def test_station_facts_are_small(station: str) -> None:
    facts = station_facts(station)
    assert len(json.dumps(facts)) < 4000


def test_station_facts_for_an_unknown_station_is_a_tool_error() -> None:
    with pytest.raises(ToolError):
        station_facts("weather")


async def test_explain_prediction_fills_missing_features_and_adds_up() -> None:
    result = await TOOLS["explain_prediction"].run(ExplainInput(median_income=8.0), None)
    assert isinstance(result, dict)
    assert "median_income" not in result["filled_in"]
    assert "latitude" in result["filled_in"]
    parts = sum(result["contributions"].values())
    assert result["baseline"] + parts == pytest.approx(result["price"], abs=1)


def test_explain_input_rejects_values_outside_the_data() -> None:
    with pytest.raises(ValidationError):
        ExplainInput(median_income=99)
    with pytest.raises(ValidationError):
        ExplainInput.model_validate({"zip_code": 94110})
