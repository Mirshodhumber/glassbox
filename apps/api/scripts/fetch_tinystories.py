"""Download TinyStories and write the 8,000-story sample the language-model journey ships with.

Source: R. Eldan and Y. Li, "TinyStories: How Small Can Language Models Be and Still Speak Coherent
English?" (2023), arXiv:2305.07759: short stories written by GPT-4 using words a young child knows.
Licensed CDLA-Sharing-1.0; the sample is shared under the same terms. The download is checked
against a known SHA-256 before use.

    uv run python scripts/fetch_tinystories.py
"""

import gzip
import hashlib
import sys
import urllib.request
from pathlib import Path

URL = (
    "https://huggingface.co/datasets/roneneldan/TinyStories/resolve/main/"
    "TinyStoriesV2-GPT4-valid.txt"
)
SHA256 = "6874bae9a4c1a4e7edcf0e53b86c17817e9cf881fc75ff2368da457b80c0585d"
SAMPLE_SIZE = 8000
SEPARATOR = "<|endoftext|>"
QUOTES = str.maketrans({"\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"'})
OUT = Path(__file__).resolve().parents[1] / (
    "src/glassbox_api/journeys/language_model/data/stories.txt.gz"
)


def select(text: str) -> list[str]:
    """The first ``SAMPLE_SIZE`` stories that are plain ASCII once curly quotes are straightened."""
    chosen = []
    for raw in text.split(SEPARATOR):
        story = raw.strip().translate(QUOTES)
        if story and story.isascii():
            chosen.append(story)
            if len(chosen) == SAMPLE_SIZE:
                break
    return chosen


def main() -> int:
    with urllib.request.urlopen(URL, timeout=300) as response:
        data = response.read()
    digest = hashlib.sha256(data).hexdigest()
    if digest != SHA256:
        print(f"Checksum mismatch: got {digest}", file=sys.stderr)
        return 1
    stories = select(data.decode("utf-8"))
    body = f"\n{SEPARATOR}\n".join(stories).encode("utf-8")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as gz:
        gz.write(body)
    print(f"{len(stories)} stories, {len(body):,} bytes -> {OUT.name}")
    print(f"sha256 {hashlib.sha256(OUT.read_bytes()).hexdigest()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
