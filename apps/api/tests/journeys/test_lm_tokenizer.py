import numpy as np

from glassbox_api.journeys.language_model.tokenizer import (
    CACHE_WORD_BYTES,
    CACHE_WORDS,
    END,
    END_TEXT,
    VOCAB_SIZE,
    Tokenizer,
    split_words,
    train_tokenizer,
)

TEXTS = ["the cat sat on the mat. the cat ran."] * 50


def small() -> Tokenizer:
    return train_tokenizer(TEXTS, vocab_size=300)


def test_full_size_constants() -> None:
    assert (VOCAB_SIZE, END, END_TEXT) == (1024, 1023, "<|end|>")


def test_words_keep_their_leading_space() -> None:
    assert split_words("Once upon a time, Lily ran!") == [
        "Once",
        " upon",
        " a",
        " time",
        ",",
        " Lily",
        " ran",
        "!",
    ]


def test_round_trips_any_text() -> None:
    tok = small()
    for text in ["Hi \U0001f44b caf\u00e9\n\n", "   ", "the cat", "", "a\tb  c"]:
        assert tok.decode(tok.encode(text)) == text


def test_frequent_words_become_single_tokens() -> None:
    tok = small()
    assert len(tok.encode(" cat")) == 1
    assert len(tok.encode(" zebra")) == len(" zebra")  # never seen: stays as bytes


def test_merges_apply_in_rank_order_and_explain_shows_each_stage() -> None:
    tok = small()
    split = tok.explain("the cat")[1]
    assert split.text == " cat"
    assert split.stages[0] == list(b" cat")
    assert split.stages[-1] == tok.encode(" cat")
    assert all(len(b) < len(a) for a, b in zip(split.stages, split.stages[1:], strict=False))


def test_end_token_and_half_characters_decode_safely() -> None:
    tok = small()
    assert tok.end_id == 299
    assert tok.token_text(tok.end_id) == END_TEXT
    assert tok.token_text(0xF0) == "\ufffd"
    assert tok.decode([*tok.encode("the"), tok.end_id]) == "the" + END_TEXT


def test_stories_are_encoded_with_an_end_token_after_each() -> None:
    tok = small()
    ids = tok.encode_stories(["the cat", "the mat"])
    assert ids.dtype == np.uint16
    assert list(ids).count(tok.end_id) == 2 and ids[-1] == tok.end_id


def test_json_round_trip_keeps_encoding() -> None:
    tok = small()
    back = Tokenizer.from_json(tok.to_json())
    assert back.encode("the mat") == tok.encode("the mat")
    assert back.vocab_size == 300


def test_cache_holds_only_short_words_and_stops_at_its_limit() -> None:
    tok = small()
    long_word = "x" * (CACHE_WORD_BYTES + 1)
    tok.encode(f"the cat {long_word}")
    assert set(tok._words) == {"the", " cat"}
    assert all(isinstance(i, int) for ids in tok._words.values() for i in ids)
    tok._words.update({f"w{i}": [1] for i in range(CACHE_WORDS - len(tok._words))})
    tok.encode(" mat")
    assert len(tok._words) == CACHE_WORDS
    assert tok.encode(" mat") == tok.explain(" mat")[0].stages[-1]
