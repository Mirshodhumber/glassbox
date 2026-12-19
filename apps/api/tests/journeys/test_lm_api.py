import math

import httpx
import pytest

BASE = "/api/v1/journeys"
WRITE = "/api/v1/predict/next-tokens"
STATIONS = ["stories", "tokens", "learning", "engine"]


async def test_language_model_is_listed_with_four_stations(client: httpx.AsyncClient) -> None:
    journeys = {j["slug"]: j for j in (await client.get(BASE)).json()}
    assert set(journeys) == {"house-prices", "digits", "language-model"}
    assert journeys["language-model"]["station_count"] == 4
    body = (await client.get(f"{BASE}/language-model")).json()
    assert [s["slug"] for s in body["stations"]] == STATIONS
    assert "TinyStories" in body["dataset"]["name"] and body["dataset"]["rows"] == 8_000


@pytest.mark.parametrize("station", STATIONS)
async def test_each_station_returns_its_kind(client: httpx.AsyncClient, station: str) -> None:
    r = await client.get(f"{BASE}/language-model/stations/{station}")
    assert r.status_code == 200, r.text
    assert r.json()["kind"] == f"lm_{station}"


async def test_stories_and_tokens_stations(client: httpx.AsyncClient) -> None:
    stories = (await client.get(f"{BASE}/language-model/stations/stories")).json()
    assert stories["stories"] == 8_000 and stories["validation_stories"] == 400
    assert len(stories["examples"]) == 3 and len(stories["common_tokens"]) == 30
    tokens = (await client.get(f"{BASE}/language-model/stations/tokens")).json()
    assert tokens["vocab_size"] == 1024 and tokens["merges"] == 767
    assert len(tokens["first_merges"]) == 24 and 2 < tokens["bytes_per_token"] < 5
    first = tokens["first_merges"][0]
    assert first["left"]["text"] + first["right"]["text"] == first["merged"]["text"]


async def test_learning_station_matches_the_record(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/language-model/stations/learning")).json()
    assert body["uniform_loss"] == pytest.approx(math.log(1024), abs=1e-3)
    assert body["checkpoints"][-1]["validation_loss"] == body["final_validation_loss"]
    assert body["curve"][-1]["step"] == body["settings"]["steps"]
    assert all(len(c["samples"]) == 3 for c in body["checkpoints"])


async def test_engine_station_shows_every_part(client: httpx.AsyncClient) -> None:
    body = (await client.get(f"{BASE}/language-model/stations/engine")).json()
    assert sum(p["weights"] for p in body["parts"]) == body["weights"] == 168_576
    example = body["example"]
    assert [t["text"] for t in example["prompt"]] == ["Once", " upon", " a", " time"]
    assert example["steps"] and all(len(s["parts"]) == 16 for s in example["steps"])
    embed = example["steps"][0]["parts"][0]
    assert embed["key"] == "embed" and len(embed["token_row"]) == 64


async def test_next_tokens_writes_and_records_a_run(client: httpx.AsyncClient) -> None:
    r = await client.post(
        WRITE, json={"text": "Once upon a time", "max_new_tokens": 4, "temperature": 0}
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert 1 <= len(body["steps"]) <= 4 and body["model"] == "tiny-transformer"
    assert body["steps"][0]["parts"][0]["key"] == "embed"
    assert body["steps"][0]["draw"] is None
    trace = (await client.get(f"/api/v1/runs/{body['run_id']}/trace")).json()
    names = [s["name"] for s in trace["spans"]]
    assert names[:3] == ["tokenize", "read prompt", "token 1"]
    assert len(names) == 2 + len(body["steps"])


async def test_same_seed_writes_the_same_text(client: httpx.AsyncClient) -> None:
    body = {"text": "Lily wanted to", "max_new_tokens": 8, "temperature": 1.0, "seed": 42}
    a = (await client.post(WRITE, json=body)).json()
    b = (await client.post(WRITE, json=body)).json()
    assert a["text"] == b["text"] and a["steps"][0]["draw"] is not None


async def test_largest_request_is_bounded(client: httpx.AsyncClient) -> None:
    body = {"text": "a b " * 50, "max_new_tokens": 40, "temperature": 1.5, "seed": 3}
    r = await client.post(WRITE, json=body)
    assert r.status_code == 200, r.text
    assert len(r.content) < 900_000
    assert r.json()["truncated"] is True


@pytest.mark.parametrize(
    "body",
    [
        {"text": ""},
        {"text": "x" * 201},
        {"text": "hi", "max_new_tokens": 41},
        {"text": "hi", "max_new_tokens": 0},
        {"text": "hi", "temperature": 2},
        {"text": "hi", "seed": -1},
        {"text": "hi", "colour": "red"},
    ],
)
async def test_next_tokens_rejects_bad_input(client: httpx.AsyncClient, body: dict) -> None:
    assert (await client.post(WRITE, json=body)).status_code == 422


async def test_emoji_and_newlines_are_written_without_errors(client: httpx.AsyncClient) -> None:
    r = await client.post(WRITE, json={"text": "\U0001f44b caf\u00e9\n\nThe", "max_new_tokens": 3})
    assert r.status_code == 200, r.text


async def test_tokens_endpoint_explains_each_word(client: httpx.AsyncClient) -> None:
    r = await client.post("/api/v1/predict/tokens", json={"text": "Once upon a time"})
    body = r.json()
    assert "".join(t["text"] for t in body["tokens"]) == "Once upon a time"
    assert [w["text"] for w in body["words"]] == ["Once", " upon", " a", " time"]
    assert body["words"][1]["stages"][0][0]["text"] == " "
    assert (await client.post("/api/v1/predict/tokens", json={"text": ""})).status_code == 422


async def test_tokens_endpoint_bounds_a_long_word(client: httpx.AsyncClient) -> None:
    letters = "".join("abcdefghijklmnopqrstuvwxyz"[(i * 7 + i // 26) % 26] for i in range(500))
    r = await client.post("/api/v1/predict/tokens", json={"text": letters})
    assert r.status_code == 200, r.text
    assert len(r.content) < 60_000
    (word,) = r.json()["words"]
    assert len(word["stages"]) == 2
    assert word["merges"] > 1
    assert "".join(t["text"] for t in word["stages"][-1]) == letters


async def test_tokens_endpoint_counts_merges(client: httpx.AsyncClient) -> None:
    r = await client.post("/api/v1/predict/tokens", json={"text": " upon"})
    (word,) = r.json()["words"]
    assert word["merges"] == len(word["stages"]) - 1
