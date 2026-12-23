"""The website serves each journey from files, so its pages open while the API sleeps.

These tests fail when the files no longer match what the API would answer. To refresh them:
``uv run python scripts/export_lessons.py ../web/public/lessons``
"""

import json
import math
from pathlib import Path
from typing import Any

import pytest

from glassbox_api.journeys.lessons import lesson_files

LESSONS = Path(__file__).parents[3] / "web" / "public" / "lessons"
MEASURED = {"ms", "compute_ms"}  # how long the engine's example took: differs on every machine


def differences(a: Any, b: Any, path: str = "") -> list[str]:
    if isinstance(a, dict) and isinstance(b, dict):
        if a.keys() != b.keys():
            return [f"{path}: keys differ"]
        return [d for k in a if k not in MEASURED for d in differences(a[k], b[k], f"{path}.{k}")]
    if isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return [f"{path}: {len(a)} items, not {len(b)}"]
        return [
            d
            for i, (x, y) in enumerate(zip(a, b, strict=True))
            for d in differences(x, y, f"{path}[{i}]")
        ]
    if isinstance(a, float) or isinstance(b, float):
        # Rounding in the last digit may differ between processors.
        return [] if math.isclose(a, b, rel_tol=0.01, abs_tol=0.02) else [f"{path}: {a} != {b}"]
    return [] if a == b else [f"{path}: {a!r} != {b!r}"]


def test_every_lesson_has_a_file_and_no_file_is_left_over() -> None:
    on_disk = {p.relative_to(LESSONS).as_posix() for p in LESSONS.rglob("*.json")}
    assert on_disk == set(lesson_files())


@pytest.mark.parametrize("name", sorted(lesson_files()))
def test_lesson_file_matches_the_api(name: str) -> None:
    committed = json.loads((LESSONS / name).read_text(encoding="utf-8"))
    assert differences(json.loads(lesson_files()[name]()), committed) == []
