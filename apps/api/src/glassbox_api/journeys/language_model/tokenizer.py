"""Byte-level byte-pair encoding (BPE): how text becomes the numbers a language model reads.

Every text is first a list of bytes (0-255), so anything can be encoded, emoji included. Training
then repeats one step: find the pair of neighbouring tokens that appears most often in the stories
and give that pair a new id of its own. After 767 merges the vocabulary has 1,024 entries: 256
bytes, 767 merged pieces, and one token that marks the end of a story.

Text is split into words first, each word carrying its leading space, so merges never cross words.
"""

import itertools
import re
from collections import Counter, defaultdict
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np
import numpy.typing as npt

VOCAB_SIZE = 1024
END = VOCAB_SIZE - 1
END_TEXT = "<|end|>"
BYTES = 256

WORD = re.compile(r" ?[A-Za-z]+| ?[0-9]+| ?[^\sA-Za-z0-9]+|\s+(?!\S)|\s+")

Pair = tuple[int, int]


def split_words(text: str) -> list[str]:
    """Words with their leading space, runs of digits, runs of punctuation, and whitespace."""
    return WORD.findall(text)


def _merge(symbols: list[int], pair: Pair, new: int) -> list[int]:
    out: list[int] = []
    i = 0
    while i < len(symbols):
        if i + 1 < len(symbols) and (symbols[i], symbols[i + 1]) == pair:
            out.append(new)
            i += 2
        else:
            out.append(symbols[i])
            i += 1
    return out


@dataclass(frozen=True)
class WordSplit:
    """One word: its bytes, then its tokens after each merge that changed it."""

    text: str
    stages: list[list[int]]


# Visitors' words are cached too, so the cache is bounded: only words as short as the stories'
# own (the longest is 23 bytes), only their final tokens, and at most this many words.
CACHE_WORD_BYTES = 24
CACHE_WORDS = 20_000


class Tokenizer:
    def __init__(self, merges: Sequence[Pair], vocab_size: int = VOCAB_SIZE) -> None:
        if len(merges) > vocab_size - BYTES - 1:
            raise ValueError("more merges than the vocabulary has room for")
        self.merges: list[Pair] = [(int(a), int(b)) for a, b in merges]
        self.vocab_size = vocab_size
        self.end_id = vocab_size - 1
        self.ranks: dict[Pair, int] = {pair: rank for rank, pair in enumerate(self.merges)}
        self.pieces: list[bytes] = [bytes([b]) for b in range(BYTES)]
        for left, right in self.merges:
            self.pieces.append(self.pieces[left] + self.pieces[right])
        self.pieces += [b""] * (vocab_size - len(self.pieces))
        self._words: dict[str, list[int]] = {}

    def _stages(self, word: str) -> list[list[int]]:
        symbols = list(word.encode("utf-8"))
        stages = [symbols]
        while len(symbols) > 1:
            pairs = set(itertools.pairwise(symbols))
            best = min(pairs, key=lambda p: self.ranks.get(p, len(self.ranks)))
            if best not in self.ranks:
                break
            symbols = _merge(symbols, best, BYTES + self.ranks[best])
            stages.append(symbols)
        return stages

    def _final(self, word: str) -> list[int]:
        cached = self._words.get(word)
        if cached is not None:
            return cached
        ids = self._stages(word)[-1]
        if len(word.encode("utf-8")) <= CACHE_WORD_BYTES and len(self._words) < CACHE_WORDS:
            self._words[word] = ids
        return ids

    def encode(self, text: str) -> list[int]:
        return [i for word in split_words(text) for i in self._final(word)]

    def encode_stories(self, stories: Sequence[str]) -> npt.NDArray[np.uint16]:
        ids: list[int] = []
        for story in stories:
            ids += self.encode(story)
            ids.append(self.end_id)
        return np.array(ids, dtype=np.uint16)

    def token_text(self, token: int) -> str:
        if token == self.end_id:
            return END_TEXT
        return self.pieces[token].decode("utf-8", errors="replace")

    def decode(self, ids: Sequence[int]) -> str:
        out: list[str] = []
        run = bytearray()
        for token in ids:
            if token == self.end_id:
                out.append(run.decode("utf-8", errors="replace") + END_TEXT)
                run = bytearray()
            else:
                run += self.pieces[token]
        out.append(run.decode("utf-8", errors="replace"))
        return "".join(out)

    def explain(self, text: str) -> list[WordSplit]:
        return [WordSplit(w, [list(s) for s in self._stages(w)]) for w in split_words(text)]

    def to_json(self) -> dict[str, object]:
        return {"vocab_size": self.vocab_size, "merges": [list(m) for m in self.merges]}

    @classmethod
    def from_json(cls, data: dict[str, object]) -> "Tokenizer":
        merges = data["merges"]
        size = data["vocab_size"]
        assert isinstance(merges, list) and isinstance(size, int)
        return cls([(int(a), int(b)) for a, b in merges], size)


def train_tokenizer(texts: Sequence[str], vocab_size: int = VOCAB_SIZE) -> Tokenizer:
    """Learn ``vocab_size - 257`` merges, most frequent pair first (ties go to the smaller pair)."""
    counts: Counter[str] = Counter()
    for text in texts:
        counts.update(split_words(text))
    words = [list(word.encode("utf-8")) for word in counts]
    freq = list(counts.values())

    pairs: Counter[Pair] = Counter()
    where: defaultdict[Pair, set[int]] = defaultdict(set)
    for w, symbols in enumerate(words):
        for pair in itertools.pairwise(symbols):
            pairs[pair] += freq[w]
            where[pair].add(w)

    merges: list[Pair] = []
    for new in range(BYTES, vocab_size - 1):
        live = [p for p, c in pairs.items() if c > 0]
        if not live:
            break
        best = max(live, key=lambda p: (pairs[p], -p[0], -p[1]))
        merges.append(best)
        for w in list(where[best]):
            old = words[w]
            for pair in itertools.pairwise(old):
                pairs[pair] -= freq[w]
            words[w] = _merge(old, best, new)
            for pair in itertools.pairwise(words[w]):
                pairs[pair] += freq[w]
                where[pair].add(w)
        del pairs[best]
        where.pop(best, None)
    return Tokenizer(merges, vocab_size)
