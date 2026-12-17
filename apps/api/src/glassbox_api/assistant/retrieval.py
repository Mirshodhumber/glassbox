"""Find the passages of Glassbox's own explanations that best match a question.

The corpus is the station narration (``content/journeys/**.mdx``), split into one chunk per
section and saved as ``corpus.json`` inside this package by ``scripts/build_corpus.py`` (the API
image does not contain ``content/``). Ranking is BM25: a few dozen short passages need no
embedding model, and every score can be explained (ADR 0004).
"""

import json
import math
import re
from collections import Counter
from collections.abc import Mapping
from dataclasses import dataclass
from functools import cache
from pathlib import Path

from pydantic import BaseModel

CORPUS_PATH = Path(__file__).with_name("corpus.json")

_STOP_WORDS = frozenset(
    [
        "a",
        "about",
        "after",
        "all",
        "also",
        "an",
        "and",
        "any",
        "are",
        "as",
        "at",
        "be",
        "been",
        "before",
        "being",
        "both",
        "but",
        "by",
        "can",
        "did",
        "do",
        "does",
        "each",
        "for",
        "from",
        "has",
        "have",
        "how",
        "i",
        "if",
        "in",
        "into",
        "is",
        "it",
        "its",
        "just",
        "me",
        "more",
        "most",
        "my",
        "no",
        "not",
        "of",
        "on",
        "only",
        "or",
        "other",
        "our",
        "out",
        "over",
        "same",
        "should",
        "so",
        "some",
        "such",
        "than",
        "that",
        "the",
        "their",
        "them",
        "then",
        "there",
        "these",
        "this",
        "to",
        "very",
        "was",
        "we",
        "were",
        "what",
        "when",
        "where",
        "which",
        "who",
        "why",
        "will",
        "with",
        "would",
        "you",
        "your",
    ]
)
_TAG_LINE = re.compile(r"^\s*</?[A-Z][A-Za-z]*\s*/?>\s*$")
_WORD = re.compile(r"[a-z0-9]+")
_SUFFIXES = ("ing", "ed", "es", "s", "e")


class Chunk(BaseModel):
    id: str
    journey: str
    station: str
    title: str
    text: str


@dataclass(frozen=True)
class Hit:
    chunk: Chunk
    score: float


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def _clean(lines: list[str]) -> str:
    text = "\n".join(line.rstrip() for line in lines)
    text = text.replace("**", "").replace("__", "")
    text = re.sub(r"^```[^\n]*$", "", text, flags=re.MULTILINE)  # fences go; the code stays
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def _sections(source: str) -> list[tuple[str, str, list[str]]]:
    """(slug, heading, lines) for the overview, the "look for" list and each deep-dive section."""
    sections: list[tuple[str, str, list[str]]] = [("overview", "", [])]
    for line in source.splitlines():
        stripped = line.strip()
        if stripped.startswith(("import ", "export ")):
            continue
        if stripped == "<LookFor>":
            sections.append(("look-for", "What to look for", []))
        elif stripped.startswith("### "):
            heading = stripped[4:].strip()
            sections.append((_slug(heading), heading, []))
        elif not _TAG_LINE.match(line):
            sections[-1][2].append(line)
    return sections


def build_chunks(content_dir: Path, titles: Mapping[str, Mapping[str, str]]) -> list[Chunk]:
    """One chunk per section of every narration file, in station order.

    ``titles`` maps each journey to its stations' titles, since journeys share station slugs.
    """
    chunks: list[Chunk] = []
    for journey_dir in sorted(p for p in content_dir.iterdir() if p.is_dir()):
        journey_titles = titles.get(journey_dir.name, {})
        order = {slug: i for i, slug in enumerate(journey_titles)}
        files = sorted(
            journey_dir.glob("*.mdx"), key=lambda p: (order.get(p.stem, len(order)), p.stem)
        )
        for path in files:
            station = path.stem
            station_title = journey_titles.get(station, station.title())
            for slug, heading, lines in _sections(path.read_text(encoding="utf-8")):
                text = _clean(lines)
                if not text:
                    continue
                chunks.append(
                    Chunk(
                        id=f"{journey_dir.name}/{station}#{slug}",
                        journey=journey_dir.name,
                        station=station,
                        title=f"{station_title} · {heading}" if heading else station_title,
                        text=text,
                    )
                )
    return chunks


def _stem(word: str) -> str:
    for suffix in _SUFFIXES:
        if word.endswith(suffix) and len(word) - len(suffix) >= 3:
            return word[: -len(suffix)]
    return word


def tokenize(text: str) -> list[str]:
    return [_stem(w) for w in _WORD.findall(text.lower()) if w not in _STOP_WORDS]


class Bm25Index:
    """Okapi BM25 over chunk titles and text.

    Titles count twice: they say what a section is about.
    """

    def __init__(self, chunks: list[Chunk], k1: float = 1.5, b: float = 0.75) -> None:
        self._chunks = chunks
        self._k1, self._b = k1, b
        self._docs = [Counter(tokenize(f"{c.title} {c.title} {c.text}")) for c in chunks]
        self._lengths = [sum(d.values()) for d in self._docs]
        self._avg_length = sum(self._lengths) / len(self._lengths) if self._lengths else 0.0
        frequency: Counter[str] = Counter()
        for doc in self._docs:
            frequency.update(doc.keys())
        n = len(chunks)
        self._idf = {t: math.log(1 + (n - df + 0.5) / (df + 0.5)) for t, df in frequency.items()}

    def search(self, query: str, k: int = 3) -> list[Hit]:
        terms = set(tokenize(query))
        if not terms:
            return []
        scored: list[Hit] = []
        for chunk, doc, length in zip(self._chunks, self._docs, self._lengths, strict=True):
            score = 0.0
            for term in terms:
                tf = doc.get(term, 0)
                if tf:
                    norm = self._k1 * (1 - self._b + self._b * length / self._avg_length)
                    score += self._idf[term] * tf * (self._k1 + 1) / (tf + norm)
            if score > 0:
                scored.append(Hit(chunk, round(score, 3)))
        scored.sort(key=lambda h: h.score, reverse=True)
        return scored[:k]


@cache
def load_corpus() -> list[Chunk]:
    return [Chunk.model_validate(c) for c in json.loads(CORPUS_PATH.read_text(encoding="utf-8"))]


@cache
def _index() -> Bm25Index:
    return Bm25Index(load_corpus())


def search(query: str, k: int = 3) -> list[Hit]:
    return _index().search(query, k)
