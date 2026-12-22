"""The stories: an 8,000-story sample of TinyStories, shipped with the code.

Every 20th story is kept aside for validation before anything else happens, so the validation loss
always measures stories the model never trained on.
"""

import functools
import gzip
from dataclasses import dataclass
from pathlib import Path

DATA_DIR = Path(__file__).parent / "data"
DATA_FILE = DATA_DIR / "stories.txt.gz"
SEPARATOR = "<|endoftext|>"
SAMPLE_SIZE = 8000
VALIDATION_EVERY = 20


@dataclass(frozen=True)
class Stories:
    train: tuple[str, ...]
    validation: tuple[str, ...]


@functools.cache
def load_stories() -> Stories:
    text = gzip.decompress(DATA_FILE.read_bytes()).decode("utf-8")
    stories = [s.strip() for s in text.split(SEPARATOR) if s.strip()]
    held_out = {i for i in range(len(stories)) if i % VALIDATION_EVERY == VALIDATION_EVERY - 1}
    return Stories(
        train=tuple(s for i, s in enumerate(stories) if i not in held_out),
        validation=tuple(s for i, s in enumerate(stories) if i in held_out),
    )
