"""The website runs a copy of the trained model. These fail when that copy is out of date.

To refresh it: ``uv run python scripts/export_browser_model.py ../web``
"""

import json
from pathlib import Path

from glassbox_api.journeys.language_model.browser import model_file, reference_file

from .test_lesson_files import differences

WEB = Path(__file__).parents[3] / "web"


def test_the_browsers_model_is_the_trained_model() -> None:
    assert (WEB / "public/model/mini.json").read_bytes().strip() == model_file()


def test_the_browsers_reference_answers_are_current() -> None:
    committed = json.loads((WEB / "src/lib/mini/reference.json").read_text(encoding="utf-8"))
    assert differences(json.loads(reference_file()), committed) == []
