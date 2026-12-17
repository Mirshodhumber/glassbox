import json
from pathlib import Path

from glassbox_api.assistant.retrieval import (
    CORPUS_PATH,
    Bm25Index,
    Chunk,
    build_chunks,
    load_corpus,
    search,
)

CONTENT = Path(__file__).parents[4] / "content" / "journeys"

MDX = """import Something from "./x"

The model is a recipe. The **learning rate** sets how big each nudge is.

<LookFor>

- Watch the surface tilt.

</LookFor>

<GoDeeper>

### The loss

Mean squared error, $$L = \\frac{1}{n}$$.

### The code

```python title="model.py"
def step(self): ...
```

</GoDeeper>
"""


def test_build_chunks_splits_sections_and_strips_mdx(tmp_path: Path) -> None:
    station_dir = tmp_path / "house-prices"
    station_dir.mkdir()
    (station_dir / "train.mdx").write_text(MDX, encoding="utf-8")

    chunks = build_chunks(tmp_path, {"train": "Training"})

    assert [c.title for c in chunks] == [
        "Training",
        "Training · What to look for",
        "Training · The loss",
        "Training · The code",
    ]
    assert chunks[0] == Chunk(
        id="house-prices/train#overview",
        journey="house-prices",
        station="train",
        title="Training",
        text="The model is a recipe. The learning rate sets how big each nudge is.",
    )
    joined = " ".join(c.text for c in chunks)
    assert "import" not in joined and "<LookFor>" not in joined and "**" not in joined
    assert "def step(self)" in chunks[3].text  # code stays: "show me the code" is a fair question


def test_index_ranks_the_relevant_chunk_first() -> None:
    hits = search("what happens if the learning rate is too big?")
    assert hits
    assert hits[0].chunk.station == "train"
    assert hits[0].score > 0


def test_search_finds_cleaning_rules() -> None:
    hits = search("which rows were removed when cleaning, and why?")
    assert hits[0].chunk.station == "clean"


def test_empty_or_stop_word_queries_find_nothing() -> None:
    assert search("") == []
    assert search("the of and is it") == []


def test_search_returns_at_most_k_hits_best_first() -> None:
    hits = Bm25Index(load_corpus()).search("price income model", k=2)
    assert len(hits) == 2
    assert hits[0].score >= hits[1].score


def test_corpus_file_matches_the_narration() -> None:
    """Fails when the station narration changes without `python scripts/build_corpus.py`."""
    from glassbox_api.journeys.house_prices.stations import STATIONS

    titles = {s.slug: s.title for s in STATIONS}
    expected = [c.model_dump() for c in build_chunks(CONTENT, titles)]
    assert json.loads(CORPUS_PATH.read_text(encoding="utf-8")) == expected
