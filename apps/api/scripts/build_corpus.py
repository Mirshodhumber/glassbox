"""Rebuild the assistant's search corpus from the station narration.

    cd apps/api && python -m uv run python scripts/build_corpus.py

Run it after editing anything under content/journeys; a test fails until you do.
"""

import json
from pathlib import Path

from glassbox_api.assistant.retrieval import CORPUS_PATH, build_chunks
from glassbox_api.journeys.house_prices.stations import STATIONS

CONTENT = Path(__file__).resolve().parents[3] / "content" / "journeys"


def main() -> None:
    chunks = build_chunks(CONTENT, {s.slug: s.title for s in STATIONS})
    payload = [c.model_dump() for c in chunks]
    CORPUS_PATH.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n"
    )
    print(f"Wrote {len(chunks)} chunks to {CORPUS_PATH}")


if __name__ == "__main__":
    main()
