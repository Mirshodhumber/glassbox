"""Write the trained model, and the answers it must reproduce, for the website.

    cd apps/api && uv run python scripts/export_browser_model.py ../web

Run it after training the model again; a test fails until you do.
"""

import sys
from pathlib import Path

from glassbox_api.journeys.language_model.browser import model_file, reference_file


def main(web: Path) -> None:
    for name, content in (
        ("public/model/mini.json", model_file()),
        ("src/lib/mini/reference.json", reference_file()),
    ):
        path = web / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content + b"\n")
        print(f"{path}: {len(content) / 1000:.0f} KB")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
