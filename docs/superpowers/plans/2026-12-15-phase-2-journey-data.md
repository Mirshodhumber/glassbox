# Phase 2 — Journey 1: data & training — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Journey 1 ("Predict house prices") runs on a real dataset end to end: real data, cleaning,
features, live training, evaluation and explained predictions, with runs stored in a database and
every station's data served by the API.

**Architecture:** One numpy pipeline module per stage (`dataset`, `model`) feeds both the live,
traced training run and the precomputed "reference model" that the station endpoints and the
prediction endpoint use, so the visuals always show what the code really computed. Traces move from
memory to SQL (SQLAlchemy 2 async + Alembic): SQLite locally, Postgres in CI and production.

**Tech Stack:** FastAPI, Pydantic v2, numpy, SQLAlchemy 2 (async), Alembic, aiosqlite, asyncpg;
Next.js 16, TanStack Query, openapi-fetch.

**Spec:** `docs/design/2026-12-15-glassbox-design.md` (§7 data model, §8 API, §9 frontend, §14 Phase 2).

## Global Constraints

- All endpoints under `/api/v1`; errors are RFC 9457 problem details; responses carry `X-Request-ID`.
- Previews are truncated (≤ 500 chars); never return a whole dataset — samples are capped (≤ 1,500 points).
- Python 3.12, ruff (line length 100), mypy strict; TypeScript strict; the generated client must match the API (CI contract job).
- Everything shown is computed from real runs/data; `pace_ms` is slow motion only.
- No new paid services. Public repo: no personal notes.

## Review Focus

1. A database written by an older schema → the app must run migrations, never `create_all` in production.
2. SQLite returns naive datetimes → every datetime the API returns is timezone-aware UTC.
3. Prediction inputs outside the data's range → 422 with a clear message, not a nonsense price.
4. An unknown journey or station slug → 404 problem details.
5. Two runs writing at once → spans stay in creation order and the stored-run cap still holds.

---

### Task 1: Dataset — load, clean, engineer features

**Files:** Create `apps/api/scripts/fetch_california_housing.py`,
`apps/api/src/glassbox_api/journeys/house_prices/data/california_housing.csv`,
`.../house_prices/dataset.py`; Test `apps/api/tests/journeys/test_dataset.py`.

**Interfaces — Produces:**
- `RAW_COLUMNS: tuple[str, ...]` (9 columns, snake_case); `FEATURES: tuple[str, ...]` = `median_income, house_age, rooms_per_household, bedrooms_per_room, people_per_household, latitude, longitude`; `TARGET = "median_house_value"`.
- `load_raw() -> Table` (`Table = dict[str, NDArray[float64]]`), 20,640 rows.
- `clean(raw: Table) -> CleanResult` with `.table` and `.steps: list[CleaningStep(name, description, rows_before, rows_after)]`. Rules: drop capped prices (≥ 500,001), drop rows with > 20 rooms or > 10 people per household.
- `engineer(table: Table) -> Table` adding the three ratio features.
- `split(n: int, test_fraction: float, seed: int) -> tuple[NDArray[int], NDArray[int]]`.

- [ ] Tests first: raw shape and columns; cleaning removes the capped prices and keeps step counts consistent (`rows_after` of step k == `rows_before` of step k+1); engineered ratios equal the hand-computed value for row 0; split is disjoint, covers all rows, and is repeatable for a seed. Run → FAIL (module missing).
- [ ] Fetch script: download the StatLib archive, verify SHA-256 `aaa5c9a6…ea681`, write the trimmed CSV with a header. Run it; commit the CSV.
- [ ] Implement `dataset.py`; tests PASS; commit.

### Task 2: Model — gradient descent, metrics, explanations

**Files:** Create `.../house_prices/model.py`; Test `tests/journeys/test_model.py`.

**Interfaces — Produces:**
- `Scaler.fit(x) / transform(x)`; `LinearModel(weights, bias, scaler, y_mean, y_std, features)` with `predict(x) -> NDArray` and `explain(row: dict[str, float]) -> Explanation(price, baseline, contributions: dict[str, float])` where `baseline + sum(contributions) == price` (to the cent).
- `train(x_train, y_train, x_val, y_val, epochs, learning_rate, on_epoch=None) -> TrainResult(model, history: list[EpochStats(epoch, train_loss, val_loss)])`.
- `evaluate(model, x, y) -> Scores(mae, rmse, r2)`; `baseline_scores(y_train, y_test) -> Scores` (predict the mean).

- [ ] Tests first: loss decreases over training; val R² > 0.6 at defaults; model beats the mean baseline; contributions add up to the price; `on_epoch` is called once per epoch. Run → FAIL.
- [ ] Implement; PASS; commit.

### Task 3: SQL trace storage + metrics

**Files:** Create `apps/api/src/glassbox_api/db.py`, `tracing/sql_store.py`, `apps/api/alembic.ini`,
`apps/api/migrations/` (env + `0001_traces`); Modify `config.py` (`database_url`, default
`sqlite+aiosqlite:///./glassbox.db`), `tracing/recorder.py`, `tracing/models.py` (`Metric`),
`main.py`; Delete `tracing/store.py`; Tests `tests/tracing/test_sql_store.py`, `tests/conftest.py`.

**Interfaces — Produces:**
- `TraceStore` protocol: `save_run, get_run, list_runs(limit), save_span, get_spans, save_metrics(run_id, metrics), get_metrics(run_id, name=None)`.
- `SqlTraceStore(engine, max_runs)`; spans ordered by insertion (surrogate integer key); upsert by id; evicting a run deletes its spans and metrics.
- `Metric(step: int, name: str, value: float)`; `RunHandle.record_metric(name, step, value)` buffers, flushed before `run.ended`.
- `migrate(database_url)` runs Alembic `upgrade head`; tests create a fresh database per test with it; `GLASSBOX_TEST_DATABASE_URL` points the suite at Postgres.

- [ ] Port every in-memory store test to the SQL store and add: datetimes come back UTC-aware; metrics round-trip in step order and filter by name; eviction removes spans and metrics. Run → FAIL.
- [ ] Implement; PASS on SQLite; commit.

### Task 4: The traced house-prices pipeline

**Files:** Create `.../house_prices/pipeline.py`; Modify `runs_service.py` (pipeline
`"house-prices"`, params `epochs 1–1000 = 150, learning_rate 0.0001–1.0 = 0.1, seed, pace_ms 0–500`),
`routes/runs.py` (`GET /runs/{id}/metrics`); Delete `pipelines/linear_regression.py`; Tests
`tests/journeys/test_pipeline.py`, `tests/test_runs_api.py`.

- [ ] Tests first: span names in order `load_data, clean, engineer_features, split, scale_features, train (+ epoch checkpoints), evaluate, predict_example`; metrics `train_loss` and `val_loss` have one value per epoch; result has `r2, mae, rmse, baseline_mae`; the API returns metrics and 404s for an unknown run. Run → FAIL.
- [ ] Implement using Tasks 1–2; PASS; commit.

### Task 5: Journeys API, station data, predictions

**Files:** Create `journeys/models.py`, `journeys/registry.py`, `.../house_prices/reference.py`
(reference model, built once per process), `.../house_prices/stations.py`, `routes/journeys.py`,
`routes/predict.py`; Tests `tests/journeys/test_journeys_api.py`, `tests/journeys/test_predict_api.py`.

**Interfaces — Produces:** `GET /journeys`, `GET /journeys/{slug}`,
`GET /journeys/{slug}/stations/{station}` returning a union discriminated by `kind`
(`data | clean | features | train | evaluate | predict`), `POST /predict/house-prices` →
`{price, baseline, contributions}`; inputs bounded to the cleaned data's range.

- [ ] Tests first: list has one journey with 6 stations in order; each station returns its `kind` with samples capped at 1,500; unknown slugs 404; prediction contributions add up; out-of-range input 422. Run → FAIL.
- [ ] Implement; PASS; commit.

### Task 6: CI, Docker, docs, generated client

- [ ] CI `api` job: Postgres 16 service; run the suite on SQLite, then again with `GLASSBOX_TEST_DATABASE_URL`.
- [ ] Dockerfile runs `alembic upgrade head` before uvicorn; compose adds Postgres.
- [ ] `npm run api:schema`; ADR 0002 (storage); architecture + README updates. Commit.

### Task 7: Web — journey pages

**Files:** Create `apps/web/src/app/journeys/[slug]/page.tsx`, `.../[station]/page.tsx`,
`src/components/journey/*`, `src/app/providers.tsx` (TanStack Query); Modify `LiveRun.tsx`,
`format.ts`, `page.tsx`.

- [ ] Tests first (Vitest) for the new pure helpers (feature labels, histogram scaling). FAIL → implement → PASS.
- [ ] Journey overview + station pages with 2D views (Phase 3 adds narration and 3D); the landing live run uses the real pipeline; predict form calls the API.
- [ ] lint, typecheck, test, build; check in the browser; commit.
