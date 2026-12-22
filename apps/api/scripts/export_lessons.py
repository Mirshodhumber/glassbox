"""Write every journey's data as the files the website serves.

    cd apps/api && python -m uv run python scripts/export_lessons.py ../web/public/lessons

Run it after changing what a station shows; a test fails until you do.
"""

import sys
from pathlib import Path

from glassbox_api.journeys.lessons import lesson_files


def main(directory: Path) -> None:
    files = lesson_files()
    total = 0
    for name, build in files.items():
        path = directory / name
        path.parent.mkdir(parents=True, exist_ok=True)
        content = build() + b"\n"
        path.write_bytes(content)
        total += len(content)
    print(f"Wrote {len(files)} files, {total / 1e6:.1f} MB, to {directory}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
