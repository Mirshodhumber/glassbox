# Token Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Journey 3, "How a language model writes": a tiny NumPy transformer trained on TinyStories, and an engine view that shows every calculation for every token it writes.

**Architecture:** A new package `glassbox_api/journeys/language_model/` holds the data loader, a byte-level BPE tokenizer, the transformer (forward, backward, Adam), the training loop and an instrumented generator with a key/value cache. A script trains the model once and commits the weights, tokenizer and training history; the server loads them. Four station payloads and two endpoints feed four Next.js station views, the last of which is the engine.

**Tech Stack:** Python 3.12, NumPy, FastAPI, Pydantic v2, pytest · Next.js 16, React 19, Tailwind 4, TanStack Query, Vitest, MDX.

**Spec:** `docs/design/2026-12-18-token-engine-design.md`

## Global Constraints

- NumPy only. Weights and inference in float32; gradient checks in float64.
- Vocabulary 1,024: ids 0–255 are bytes, 256–1022 are the 767 learned merges, 1023 is `<|end|>` (end of story).
- Context 64 tokens, width 64, 2 layers, 4 heads of 16, feed-forward 256 with tanh-approximated GELU, pre-norm LayerNorm (eps 1e-5), no biases in linear layers, output tied to the token embedding. Exactly 168,576 weights.
- Words split GPT-2 style: a word carries its leading space.
- `POST /api/v1/predict/next-tokens`: `text` 1–200 characters, `max_new_tokens` 1–40, `temperature` 0–1.5, optional `seed` 0–2,147,483,647. `POST /api/v1/predict/tokens`: `text` 1–500 characters. Prompt plus new tokens never exceed 64; the prompt keeps its last `64 − max_new_tokens` tokens.
- Numbers in API responses rounded to 4 decimals.
- Shipped weights under 2 MB. The story sample is CDLA-Sharing-1.0 with a README naming the source; the rest of the repo stays MIT.
- Copy: plain language, sentence case, no invented numbers; slow motion always labelled ("computed in N ms, replayed slowly").
- Python runs as `python -m uv run …` from `apps/api` on this machine. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Emoji, accents, newlines or only spaces in the text → encoded byte by byte, decoded without crashing; a token that is half of a multi-byte character shows as `�`, never an error. (Task 2 and Task 5 tests.)
2. A prompt longer than the context → keeps its last tokens, `truncated: true`, still runs. (Task 5 test.)
3. The model picks `<|end|>` → generation stops, `stopped` says `"end_of_story"`, fewer steps than asked. (Task 5 test.)
4. Same seed → same text; temperature 0 → always the top token, no random draw. (Task 5 test.)
5. Largest request (200 characters, 40 tokens) → response JSON stays under 600 KB and computes in under a second. (Task 7 test.)

---

### Task 1: The story sample

**Files:**
- Create: `apps/api/scripts/fetch_tinystories.py`
- Create: `apps/api/src/glassbox_api/journeys/language_model/__init__.py` (docstring only)
- Create: `apps/api/src/glassbox_api/journeys/language_model/corpus.py`
- Create: `apps/api/src/glassbox_api/journeys/language_model/data/stories.txt.gz`, `data/README.md`
- Test: `apps/api/tests/journeys/test_lm_corpus.py`

**Interfaces:**
- Produces: `load_stories() -> Stories` (cached); `Stories(train: tuple[str, ...], validation: tuple[str, ...])`; `VALIDATION_EVERY = 20`; `SAMPLE_SIZE = 8000`; `DATA_FILE`.

- [ ] **Step 1:** Write `fetch_tinystories.py`: downloads `TinyStoriesV2-GPT4-valid.txt` from `huggingface.co/datasets/roneneldan/TinyStories/resolve/main/` into a new empty folder given as an argument, splits on `<|endoftext|>`, strips each story, keeps stories that are pure ASCII after replacing curly quotes (’‘“” → '"), takes the first 8,000, writes them gzip-compressed joined by `\n<|endoftext|>\n` (fixed gzip mtime 0 so the file is reproducible), and prints the SHA-256 of the download and of the output.
- [ ] **Step 2:** Run it into an empty scratch folder and move `stories.txt.gz` into `data/`. Write `data/README.md`: source (Eldan & Li, 2023, arXiv:2305.07759, GPT-4 written stories), file, selection rule, both hashes, license CDLA-Sharing-1.0 with the sample shared under the same terms.
- [ ] **Step 3: Write the failing tests**

```python
def test_sample_has_8000_stories_split_one_in_twenty():
    s = load_stories()
    assert len(s.train) + len(s.validation) == 8000
    assert len(s.validation) == 400

def test_split_is_by_story_and_stable():
    s = load_stories()
    assert not set(s.train) & set(s.validation)
    assert s.validation[0] == load_stories().validation[0]

def test_stories_are_clean_text():
    s = load_stories()
    assert all(story.strip() == story and story for story in s.train[:100])
    assert all("<|endoftext|>" not in story for story in s.train)
```

- [ ] **Step 4:** Run `python -m uv run pytest tests/journeys/test_lm_corpus.py -q` → FAIL (module missing).
- [ ] **Step 5:** Implement `corpus.py`: read gzip, split on the separator, story `i` goes to validation when `i % VALIDATION_EVERY == VALIDATION_EVERY - 1`.
- [ ] **Step 6:** Run the tests → PASS. Commit `feat: TinyStories sample for the language-model journey`.

### Task 2: Byte-level BPE tokenizer

**Files:**
- Create: `apps/api/src/glassbox_api/journeys/language_model/tokenizer.py`
- Test: `apps/api/tests/journeys/test_lm_tokenizer.py`

**Interfaces:**
- Produces:
  - `VOCAB_SIZE = 1024`, `END = 1023`, `END_TEXT = "<|end|>"`
  - `split_words(text: str) -> list[str]` — regex `r" ?[A-Za-z]+| ?[0-9]+| ?[^\sA-Za-z0-9]+|\s+(?!\S)|\s+"` (GPT-2's shape, ASCII letters)
  - `train_tokenizer(texts: Sequence[str], vocab_size: int = VOCAB_SIZE) -> Tokenizer`
  - `class Tokenizer`: `merges: list[tuple[int, int]]` (rank order), `encode(text: str) -> list[int]`, `encode_stories(stories: Sequence[str]) -> np.ndarray` (uint16, each story followed by `END`), `decode(ids: Sequence[int]) -> str` (UTF-8 with `errors="replace"`), `token_text(id: int) -> str`, `explain(text: str) -> list[WordSplit]`, `to_json() -> dict`, `from_json(data: dict) -> Tokenizer`
  - `WordSplit(text: str, stages: list[list[int]])` — the word's token ids before any merge (bytes) and after each merge that changed it

- [ ] **Step 1: Write the failing tests**

```python
TEXTS = ["the cat sat on the mat. the cat ran."] * 50

def test_round_trips_any_text():
    tok = train_tokenizer(TEXTS, vocab_size=300)
    for text in ["Hi 👋 café\n\n", "   ", "the cat", ""]:
        assert tok.decode(tok.encode(text)) == text

def test_frequent_words_become_single_tokens():
    tok = train_tokenizer(TEXTS, vocab_size=300)
    assert len(tok.encode(" cat")) == 1

def test_merges_apply_in_rank_order_and_explain_shows_each_stage():
    tok = train_tokenizer(TEXTS, vocab_size=300)
    split = tok.explain("the cat")[1]
    assert split.text == " cat"
    assert split.stages[0] == list(b" cat")
    assert split.stages[-1] == tok.encode(" cat")
    assert all(len(b) < len(a) for a, b in zip(split.stages, split.stages[1:]))

def test_end_token_and_half_characters_decode_safely():
    tok = train_tokenizer(TEXTS, vocab_size=300)
    assert tok.token_text(END) == "<|end|>"
    assert tok.token_text(0xF0) == "\ufffd"

def test_json_round_trip_keeps_encoding():
    tok = train_tokenizer(TEXTS, vocab_size=300)
    assert Tokenizer.from_json(tok.to_json()).encode("the mat") == tok.encode("the mat")
```

(`vocab_size=300` in tests: 256 bytes + 43 merges + `END`; `END` is always the last id, `vocab_size - 1`.)

- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Training counts word frequencies once, then repeats: count adjacent pairs weighted by word frequency, merge the most frequent (ties: the smallest pair), update words. Encoding applies the lowest-rank merge present until none applies, cached per word.
- [ ] **Step 4:** Run → PASS. Commit `feat: byte-level BPE tokenizer that can explain its merges`.

### Task 3: The transformer, forward and backward

**Files:**
- Create: `apps/api/src/glassbox_api/journeys/language_model/model.py`
- Test: `apps/api/tests/journeys/test_lm_model.py`

**Interfaces:**
- Produces:
  - `Config(vocab: int = 1024, context: int = 64, width: int = 64, layers: int = 2, heads: int = 4, hidden: int = 256)` (frozen dataclass; `head_size` property)
  - `Params = dict[str, np.ndarray]` with keys `tok_emb (V,d)`, `pos_emb (T,d)`, `l{i}.ln1_g`, `l{i}.ln1_b`, `l{i}.wq`, `l{i}.wk`, `l{i}.wv`, `l{i}.wo (d,d)`, `l{i}.ln2_g`, `l{i}.ln2_b`, `l{i}.w1 (d,hidden)`, `l{i}.w2 (hidden,d)`, `lnf_g`, `lnf_b`
  - `init_params(cfg: Config, seed: int, dtype=np.float32) -> Params` — normal(0, 0.02); `wo` and `w2` scaled by `1/sqrt(2*layers)`; gains 1, biases 0
  - `count_weights(params: Params) -> int`
  - `forward(params, cfg, ids: np.ndarray (B,T)) -> tuple[np.ndarray logits (B,T,V), Cache]`
  - `loss_and_grads(params, cfg, ids: np.ndarray (B,T+1)) -> tuple[float, Params]` — mean next-token cross-entropy over all positions
  - `layer_norm`, `gelu` (tanh form), `softmax` as module functions the engine reuses
  - `class Adam(params, lr, betas=(0.9, 0.95), eps=1e-8)` with `step(grads, lr)`; gradients clipped to global norm 1.0 inside `step`

- [ ] **Step 1: Write the failing tests**

```python
TINY = Config(vocab=11, context=6, width=8, layers=2, heads=2, hidden=16)

def test_full_size_model_has_exactly_168576_weights():
    assert count_weights(init_params(Config(), seed=0)) == 168_576

def test_gradients_match_numerical_estimates():
    p = init_params(TINY, seed=1, dtype=np.float64)
    ids = np.random.default_rng(2).integers(0, 11, (2, 7))
    _, grads = loss_and_grads(p, TINY, ids)
    for name in p:  # every weight group, a few entries each
        for idx in sample_indices(p[name], 3, seed=3):
            assert numerical_grad(p, name, idx, ids) == pytest.approx(grads[name][idx], rel=1e-4, abs=1e-7)

def test_later_tokens_never_change_earlier_outputs():
    p = init_params(TINY, seed=1)
    a = np.array([[1, 2, 3, 4, 5, 6]]); b = a.copy(); b[0, 4:] = [9, 10]
    assert np.allclose(forward(p, TINY, a)[0][0, :4], forward(p, TINY, b)[0][0, :4])

def test_memorises_one_sentence():
    p = init_params(TINY, seed=4); opt = Adam(p, lr=1e-2)
    ids = np.array([[1, 2, 3, 4, 5, 6, 7]])
    for _ in range(300):
        loss, g = loss_and_grads(p, TINY, ids); opt.step(g, lr=1e-2)
    assert loss < 0.05
```

(`numerical_grad` and `sample_indices` are test helpers: central difference with h = 1e-5 on the float64 loss.)

- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement forward with a `Cache` of every intermediate the backward pass needs; backward by hand (LayerNorm, causal softmax attention, GELU, embedding scatter-add with `np.add.at`, tied output adds into `tok_emb`).
- [ ] **Step 4:** Run → PASS. Commit `feat: a NumPy transformer with hand-written backpropagation`.

### Task 4: Training, checkpoints and artifacts

**Files:**
- Create: `apps/api/src/glassbox_api/journeys/language_model/train.py`
- Create: `apps/api/src/glassbox_api/journeys/language_model/artifacts.py`
- Test: `apps/api/tests/journeys/test_lm_train.py`

**Interfaces:**
- Consumes: Task 2 `Tokenizer`, Task 3 `Config`, `init_params`, `loss_and_grads`, `Adam`, `forward`.
- Produces:
  - `TrainSettings(steps: int = 6000, batch: int = 32, peak_lr: float = 3e-3, final_lr: float = 3e-4, warmup: int = 100, seed: int = 2026, eval_windows: int = 128, log_every: int = 10, checkpoints: tuple[int, ...] = (0, 50, 100, 200, 500, 1000, 2000, 4000))` — the last step is always a checkpoint too
  - `SAMPLE_PROMPTS = ("Once upon a time", "Lily wanted to", "The little dog")`, `SAMPLE_TOKENS = 24`
  - `learning_rate(step: int, s: TrainSettings) -> float` — linear warm-up, then cosine from peak to final
  - `eval_windows(tokens: np.ndarray, cfg: Config, count: int, seed: int) -> np.ndarray (count, T+1)` — fixed, seeded
  - `validation_loss(params, cfg, windows) -> float`
  - `greedy(params, cfg, tok, prompt: str, n: int) -> str`
  - `train(tok, train_tokens, val_tokens, cfg, s, on_log=None) -> TrainResult` with `params`, `curve: list[CurvePoint(step, train_loss)]`, `checkpoints: list[CheckpointRecord(step, train_loss, validation_loss, samples: list[Sample(prompt, text)])]`, `seconds`, `tokens_seen`
  - `artifacts.save(dir, tok, params, cfg, result, data_sha256)` writing `tokenizer.json`, `weights.npz` (float32), `training.json` (keys `config`, `settings`, `weights`, `curve`, `checkpoints`, `seconds`, `tokens_seen`, `final_validation_loss`, `data_sha256`); `artifacts.load(dir) -> Artifacts(tok, params, cfg, training: dict)`

- [ ] **Step 1: Write the failing tests**

```python
def test_learning_rate_warms_up_then_decays():
    s = TrainSettings(steps=1000, warmup=100)
    assert learning_rate(0, s) < learning_rate(99, s) == pytest.approx(s.peak_lr, rel=0.02)
    assert learning_rate(999, s) == pytest.approx(s.final_lr, rel=0.02)

def test_short_run_lowers_validation_loss_and_records_checkpoints(tmp_path):
    result = train(tok, train_ids, val_ids, TINY_CFG, TrainSettings(steps=60, batch=8, checkpoints=(0, 30), eval_windows=16))
    first, last = result.checkpoints[0], result.checkpoints[-1]
    assert [c.step for c in result.checkpoints] == [0, 30, 60]
    assert last.validation_loss < first.validation_loss
    assert all(len(c.samples) == 3 for c in result.checkpoints)

def test_artifacts_round_trip(tmp_path):
    save(tmp_path, tok, result.params, TINY_CFG, result, "abc")
    back = load(tmp_path)
    assert back.tok.encode("the cat") == tok.encode("the cat")
    assert all(np.array_equal(back.params[k], result.params[k]) for k in result.params)
    assert back.training["checkpoints"][-1]["validation_loss"] == result.checkpoints[-1].validation_loss
```

(Fixture: a tokenizer trained on the first 300 training stories with `vocab_size=300`, `TINY_CFG = Config(vocab=300, context=32, width=16, layers=1, heads=2, hidden=32)`.)

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; batches are random windows of `T+1` tokens from the concatenated training ids. **Step 4:** Run → PASS. Commit `feat: training loop with recorded checkpoints and samples`.

### Task 5: The instrumented engine

**Files:**
- Create: `apps/api/src/glassbox_api/journeys/language_model/engine.py`
- Test: `apps/api/tests/journeys/test_lm_engine.py`

**Interfaces:**
- Consumes: Task 3 model functions, Task 2 tokenizer.
- Produces:
  - `PART_KEYS`: `"embed"`, then per layer `l{n}.norm1`, `l{n}.attention`, `l{n}.add1`, `l{n}.norm2`, `l{n}.feed_forward`, `l{n}.add2` (n = 1, 2), then `"final_norm"`, `"scores"`, `"pick"`
  - `multiply_adds(cfg: Config, part: str, context_len: int) -> int` — embed 64; norm 3·d; attention `3d² + 2·n·d + d²` (q/k/v, scores and mix over n tokens, output); add d; feed-forward `2·d·hidden`; final_norm 3·d; scores `d·V`; pick V
  - `generate(params, cfg, tok, text, max_new_tokens, temperature, seed) -> Generation` with `prompt: list[int]`, `truncated: bool`, `steps: list[Step]`, `stopped: Literal["length", "end_of_story"]`, `prefill_multiply_adds: int`, `compute_ms: float`
  - `Step`: `position`, `token_in: int`, `parts: list[Part]`, `top: list[Candidate]` (10, by probability), `picked: Candidate`, `draw: float | None`, `multiply_adds: int`
  - `Part`: `key`, `vector: np.ndarray | None` (the token's 64 numbers after the part; `None` for scores and pick), `heads: np.ndarray | None` (attention: 4 × context weights), `neurons: np.ndarray | None` (feed-forward: 256 after GELU), `multiply_adds`, `ms`
  - `Candidate(id, score, probability)` — `score` is the raw logit, `probability` after temperature
- Generation runs the prompt through once to fill a key/value cache (the model's memory of earlier tokens), then for each new token computes only that token, part by part, timing each with `perf_counter_ns`. Picking: temperature 0 takes the argmax and draws nothing; otherwise probabilities are sorted high to low and the first token whose running total reaches the drawn number is picked.

- [ ] **Step 1: Write the failing tests**

```python
def test_cached_engine_matches_the_plain_forward_pass(lm):
    gen = generate(*lm, "the cat", max_new_tokens=3, temperature=0, seed=0)
    ids = gen.prompt + [s.picked.id for s in gen.steps]
    logits, _ = forward(lm.params, lm.cfg, np.array([ids[:-1]]))
    probs = softmax(logits[0, -1])
    assert gen.steps[-1].top[0].probability == pytest.approx(probs.max(), abs=1e-5)

def test_probabilities_sum_to_one_and_parts_add_up(lm):
    step = generate(*lm, "the", 1, 1.0, seed=1).steps[0]
    assert sum(c.probability for c in step.top) <= 1.0 + 1e-6
    assert [p.key for p in step.parts] == PART_KEYS
    assert step.multiply_adds == sum(p.multiply_adds for p in step.parts)
    assert all(np.isclose(p.heads.sum(axis=1), 1).all() for p in step.parts if p.heads is not None)

def test_temperature_zero_is_greedy_and_seed_repeats(lm):
    g = generate(*lm, "the", 5, 0, seed=None)
    assert all(s.draw is None and s.picked.id == s.top[0].id for s in g.steps)
    assert generate(*lm, "the", 5, 1.2, seed=7).steps == generate(*lm, "the", 5, 1.2, seed=7).steps

def test_long_prompt_keeps_its_end_and_any_text_runs(lm):
    g = generate(*lm, "the cat sat " * 40, max_new_tokens=10, temperature=0, seed=0)
    assert g.truncated and len(g.prompt) + len(g.steps) <= lm.cfg.context
    assert generate(*lm, "👋", 2, 0, seed=0).steps

def test_stops_at_end_of_story(memorised):
    g = generate(*memorised, "the cat sat", 10, 0, seed=0)
    assert g.stopped == "end_of_story" and g.steps[-1].picked.id == END and len(g.steps) < 10
```

(Fixture `lm`: a tiny config with random weights; `memorised`: Task 3's memorising loop on `"the cat sat.<|end|>"` encoded with a small tokenizer.)

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat: an engine that records every part of every token`.

### Task 6: Train the real model and ship it

**Files:**
- Create: `apps/api/scripts/train_token_engine.py`
- Create: `apps/api/src/glassbox_api/journeys/language_model/data/tokenizer.json`, `weights.npz`, `training.json`
- Create: `apps/api/src/glassbox_api/journeys/language_model/reference.py`
- Test: `apps/api/tests/journeys/test_lm_reference.py`

**Interfaces:**
- Produces: `reference() -> Artifacts` (cached load of `data/`), `train_tokens()`, `validation_tokens()` (cached, encoded stories).

- [ ] **Step 1:** Write the script: trains the tokenizer on the training stories, encodes both splits, benchmarks 20 steps, chooses `steps = min(6000, steps that fit in 45 minutes)` and prints the choice, trains with `on_log` printing progress, saves artifacts with the SHA-256 of `stories.txt.gz`.
- [ ] **Step 2:** Run it in the background: `python -m uv run python scripts/train_token_engine.py` → writes the three files.
- [ ] **Step 3: Write the failing tests**

```python
def test_shipped_weights_reproduce_the_recorded_validation_loss():
    ref = reference()
    windows = eval_windows(validation_tokens(), ref.cfg, ref.training["settings"]["eval_windows"], ref.training["settings"]["seed"])
    assert validation_loss(ref.params, ref.cfg, windows) == pytest.approx(ref.training["final_validation_loss"], abs=2e-3)

def test_shipped_model_is_the_designed_size_and_small():
    assert count_weights(reference().params) == 168_576
    assert (DATA_DIR / "weights.npz").stat().st_size < 2_000_000

def test_shipped_tokenizer_was_trained_on_this_sample():
    assert reference().training["data_sha256"] == sha256(DATA_DIR / "stories.txt.gz")
```

- [ ] **Step 4:** Run → PASS once the files exist. Commit `feat: the trained token engine, its tokenizer and training record`.

### Task 7: Stations and endpoints

**Files:**
- Create: `apps/api/src/glassbox_api/journeys/lm_models.py`, `apps/api/src/glassbox_api/journeys/language_model/stations.py`
- Modify: `journeys/station_data.py`, `journeys/registry.py`, `routes/predict.py`
- Regenerate: `packages/api-client` via `npm run api:schema`
- Test: `apps/api/tests/journeys/test_lm_stations.py`, `tests/journeys/test_predict_api.py`, `tests/journeys/test_journeys_api.py`

**Interfaces:**
- Produces (API, all `ResponseModel`):
  - `TokenPiece(id, text)`; `WordSplitOut(text, stages: list[list[TokenPiece]])`; `TokenizeResult(tokens: list[TokenPiece], words: list[WordSplitOut], characters, bytes)`
  - `EnginePartOut(key, title, vector: list[float] | None, heads: list[list[float]] | None, neurons: list[float] | None, multiply_adds, ms)`; `CandidateOut(id, text, score, probability)`; `EngineStepOut(position, token_in: TokenPiece, parts, top, picked, draw, multiply_adds)`; `EngineRun(model: Literal["tiny-transformer"], run_id, prompt: list[TokenPiece], truncated, steps, stopped, text, prefill_multiply_adds, compute_ms, temperature)`
  - Stations: `LmStoriesStation(kind="lm_stories", stories, train_stories, validation_stories, characters, tokens, examples: list[str] (3), common_tokens: list[TokenCount] (30))`; `LmTokensStation(kind="lm_tokens", vocab_size, merges, bytes_per_token, first_merges: list[MergeOut(rank, left, right, merged)] (24), example: TokenizeResult)`; `LmLearningStation(kind="lm_learning", weights, settings, curve, checkpoints, seconds, tokens_seen, uniform_loss = ln 1024, final_validation_loss)`; `LmEngineStation(kind="lm_engine", weights, parts: list[ArchitecturePart(key, title, shape, weights)], example: EngineRun)` — the example is `"Once upon a time"`, 16 tokens, temperature 0
- Journey `"language-model"`, title "How a language model writes", stations `stories` "The stories", `tokens` "Tokens", `learning` "Learning", `engine` "The engine"; dataset TinyStories, CDLA-Sharing-1.0, 8,000 stories.
- `POST /predict/tokens` → `TokenizeResult`; `POST /predict/next-tokens` → `EngineRun`, recorded as a `RunKind.PREDICT` run named `Write: <first 40 characters>` with a `tokenize` span (`SpanType.DATA`) and one `token N` span (`SpanType.PREDICT`) per new token, its part timings and multiply-adds as attributes.

- [ ] **Step 1: Write the failing tests**

```python
async def test_next_tokens_writes_and_records_a_run(client):
    r = await client.post("/api/v1/predict/next-tokens", json={"text": "Once upon a time", "max_new_tokens": 4, "temperature": 0})
    body = r.json()
    assert r.status_code == 200 and len(body["steps"]) <= 4
    assert body["steps"][0]["parts"][0]["key"] == "embed"
    trace = (await client.get(f"/api/v1/runs/{body['run_id']}/trace")).json()
    assert [s["name"] for s in trace["spans"]][:2] == ["tokenize", "token 1"]

async def test_largest_request_is_bounded(client):
    r = await client.post("/api/v1/predict/next-tokens", json={"text": "a" * 200, "max_new_tokens": 40, "temperature": 1.5, "seed": 3})
    assert r.status_code == 200 and len(r.content) < 600_000

@pytest.mark.parametrize("body", [{"text": ""}, {"text": "x" * 201}, {"text": "hi", "max_new_tokens": 41}, {"text": "hi", "temperature": 2}])
async def test_next_tokens_rejects_bad_input(client, body):
    assert (await client.post("/api/v1/predict/next-tokens", json=body)).status_code == 422

async def test_tokens_endpoint_explains_each_word(client):
    body = (await client.post("/api/v1/predict/tokens", json={"text": "Once upon a time"})).json()
    assert "".join(t["text"] for t in body["tokens"]) == "Once upon a time"
    assert body["words"][1]["text"] == " upon"
```

Plus station tests: each of the four stations validates and has its `kind`; the engine example's steps all have 16 parts; the learning curve's last validation loss equals `final_validation_loss`; the journeys list has three entries.

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; `warm_up` for the journey loads the reference. **Step 4:** Run the full API suite, ruff, ruff format, mypy → PASS. Run `npm run api:schema` from the repo root. Commit `feat: language-model stations and the next-tokens endpoint`.

### Task 8: Journey wiring, three station views and the narration

**Files:**
- Modify: `apps/web/src/lib/journeys.ts`, `apps/web/src/content/narration.ts`, `apps/web/src/components/journey/StationPage.tsx`
- Create: `content/journeys/language-model/{stories,tokens,learning,engine}.mdx`
- Create: `apps/web/src/components/journey/lm/{StoriesView,TokensView,LearningView}.tsx`, `apps/web/src/components/lm/TokenChips.tsx`, `apps/web/src/hooks/useTokenize.ts`
- Test: `apps/web/src/components/lm/lm.test.tsx` (plus the existing content and journeys tests, which cover the new entries)

**Interfaces:**
- Consumes: Task 7 types from `@glassbox/api-client`.
- Produces: `TokenChips({ tokens, highlight? })` — one chip per token, a leading space drawn as `·`, `<|end|>` as "end of story", the id under each chip; `useTokenize()` — TanStack mutation on `/api/v1/predict/tokens`.

- [ ] **Step 1:** Tests: `TokenChips` renders `·upon` for `" upon"` and shows ids; TokensView re-tokenizes typed text (mock the mutation) and shows the merge stages of each word; LearningView shows "Uniform guess" at `ln 1024 = 6.93` and the samples of the first and last checkpoints. Run → FAIL.
- [ ] **Step 2:** Implement. JOURNEY_META number 3, kind "Text · tiny transformer". Narration: each MDX has plain text, a `<LookFor>` and one `<GoDeeper>` with math and a word-for-word code quote (`tokenizer.py`, `train.py`, `model.py`, `engine.py`).
- [ ] **Step 3:** Run `npm test -w @glassbox/web`, `npm run typecheck -w @glassbox/web`, `npm run lint -w @glassbox/web` → PASS. Commit `feat: language-model journey pages for stories, tokens and learning`.

### Task 9: The engine view

**Files:**
- Create: `apps/web/src/components/journey/lm/EngineView.tsx`
- Create: `apps/web/src/components/lm/engine/{parts.ts,EngineMachine.tsx,PartDetail.tsx,VectorStrip.tsx,Gauges.tsx,useEnginePlayback.ts}`, `apps/web/src/hooks/useEngineRun.ts`
- Test: `apps/web/src/components/lm/engine/engine.test.tsx`

**Interfaces:**
- Consumes: `EngineRun`, `LmEngineStation`.
- Produces:
  - `PARTS: Record<string, { title: string; group: "in" | "layer" | "out"; plain: string; formula: string }>` keyed by the API's part keys (`l1.attention` etc. share text by suffix)
  - `useEnginePlayback(run, { speedMs })` → `{ step, part, playing, play(), pause(), next(), prev(), seek(step, part) }`; advancing past `pick` moves to the next token's `embed`
  - `VectorStrip({ values, previous? })` — 64 cells, diverging colour scale centred on 0, scaled by the largest absolute value of that vector, changed cells outlined when `previous` is given
  - `EngineMachine` — the parts in order as connected components with the stream strip running through; active part highlighted; stacks vertically below 640px
  - `PartDetail` — plain explanation, KaTeX formula, numbers in and out (strip plus min, max, mean), attention bars per head over the context tokens, the 12 strongest neurons, the top-10 bars and the draw band for `pick`
  - `Gauges` — multiply-adds for the part and the token so far, server time, and "computed in N ms, replayed slowly"

- [ ] **Step 1:** Tests: playback walks `embed → … → pick` then the next token's `embed`; `prev` from the first part of token 2 lands on token 1's `pick`; PartDetail for an attention part shows 4 heads with bars labelled by context token; for `pick` with temperature 0 it says the top token is always taken; Gauges sums multiply-adds up to the current part; the machine renders a vertical layout class under 640px. Run → FAIL.
- [ ] **Step 2:** Implement. The station opens on the example run at step 1 `embed`, paused; Run sends a new request and starts playing. Clicking a written token seeks to its step. Speed: slow / normal / fast (1,200 / 600 / 250 ms per part). Temperature slider 0–1.5, step 0.1.
- [ ] **Step 3:** Run the web tests, typecheck, lint → PASS. Commit `feat: the token engine view`.

### Task 10: Documentation

**Files:**
- Modify: `README.md`, `docs/design/2026-12-15-glassbox-design.md` (roadmap: 6b is the token engine; the coding helper and playground are set aside)
- Create: `docs/adr/0005-token-engine-ships-trained-weights.md`
- Run: `apps/api/scripts/build_corpus.py` if it reads the narration folders, so the assistant can search the new journey

- [ ] **Step 1:** Write the ADR (context, decision, consequences: reproducible script, weights checked against the recorded validation loss) and the README section (what works today, Journey 3, a screenshot added after the browser check).
- [ ] **Step 2:** Run every check (API: pytest, ruff, ruff format --check, mypy; web: test, typecheck, lint, build). Commit `docs: the token engine in the README, roadmap and ADR 0005`.

## Closing checks

- Browser: all four stations at desktop and 375 px; run the engine at temperature 0 and 1.2; step through every part of one token; click a written token; run with an emoji prompt; open the run in the run viewer.
- Expected: no console errors, no sideways scrolling, numbers on screen match the API response.
