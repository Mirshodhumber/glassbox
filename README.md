# Glassbox

[![CI](https://github.com/Mirshodhumber/glassbox/actions/workflows/ci.yml/badge.svg)](https://github.com/Mirshodhumber/glassbox/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

**Watch machine learning happen — step by step.**

Glassbox is the opposite of a black box. It records every step of a real model — loading data, training,
evaluating, predicting — and streams it to the browser as it runs. Click any step to see what went in,
what came out, and what it measured. Nothing on screen is a pre-made animation.

![A live training run on census data: every step on a timeline, the loss falling, and the prediction explained](docs/assets/live-run.jpg)

> 🚧 **Under active development.** Phases 1–2 are done: a real model on real data, traced end to end, with
> six station pages. Phase 3 adds narration and 3D. Read the
> [system design](docs/design/2026-12-15-glassbox-design.md) and the [architecture notes](docs/architecture.md).

## What works today

- **Real data** — 20,640 California neighbourhoods from the 1990 US Census, cleaned by three documented
  rules, with three engineered features.
- **A real ML pipeline** — linear regression trained by gradient descent in NumPy, scored on held-out data
  against a "just guess the average" baseline (typical error $43k vs. $77k).
- **Live traces** — each step is recorded as a timed span and streamed over Server-Sent Events; a browser that
  joins late gets the full history replayed first. Runs, spans and per-epoch metrics are stored in SQL.
- **A six-station journey** — data, cleaning, features, training, evaluation and prediction, each page drawn
  from typed API data. Try your own neighbourhood and see every dollar of the prediction explained.
- **Typed end to end** — the TypeScript client is generated from the API's OpenAPI schema, and CI fails if they
  drift apart.
- **Built to be public** — RFC 9457 error responses, request IDs, CORS, gzip, input bounds, limits on
  concurrent and stored runs.

![Station 1: the census data on a map, coloured by price, with every column profiled](docs/assets/journey-data.jpg)

## The idea: everything is a trace

Training a model, making a prediction, answering a question — all of them produce the same thing: a **run**
made of nested **spans**, each with timing, inputs, outputs and metrics
([ADR 0001](docs/adr/0001-everything-is-a-trace.md)). One viewer draws any of them.

```text
Run "Predict house prices · linear regression"           ok   1.1 s
├── load_data                    data     20,640 rows
├── clean                        data     19,575 rows kept
│   ├── drop_capped_prices       data     −965
│   ├── drop_implausible_rooms   data     −68
│   └── drop_implausible_occupancy        −32
├── engineer_features            data     7 features
├── split                        data     15,660 train / 3,915 test
├── scale_features               data
├── train                        train    150 epochs, final loss 0.371
│   ├── epoch 1                  train    train 0.80 · test 0.76
│   ├── …
│   └── epoch 150                train
├── evaluate                     eval     R² 0.61 · typical error $43,368
└── predict_example              predict  $193,862, explained
```

## Run it locally

Requirements: Python 3.12 with [uv](https://docs.astral.sh/uv/), and Node.js 20+.

```bash
# 1. API — http://localhost:8000/docs (creates a SQLite database and migrates it on startup)
cd apps/api
uv sync
uv run uvicorn glassbox_api.main:app --reload

# 2. Web — http://localhost:3000 (in a second terminal, from the repo root)
npm install
npm run dev:web
```

Or run the API with Postgres in Docker: `docker compose -f infra/docker-compose.yml up --build`.

## Checks

```bash
cd apps/api && uv run pytest && uv run ruff check . && uv run mypy src   # API
npm test -w @glassbox/web && npm run typecheck -w @glassbox/web          # Web
npm run api:schema                                                       # regenerate the typed client
```

## Project structure

```text
glassbox/
├── apps/
│   ├── api/            FastAPI backend: journeys (data, model, stations), tracing, SQL storage, REST + SSE
│   └── web/            Next.js frontend: live run, trace viewer, journey stations
├── packages/
│   └── api-client/     TypeScript client generated from the API's OpenAPI schema
├── infra/              docker-compose
├── docs/               design, architecture, decisions (ADRs), plans
└── .github/workflows/  CI: lint, types, tests, contract check, Docker build
```

## Stack

| Layer | Today | Planned |
|---|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS, TanStack Query | React Three Fiber for 3D stations |
| Backend | FastAPI, Pydantic v2, NumPy, SQLAlchemy 2, Alembic | scikit-learn, PyTorch, pgvector, Redis |
| Data | SQLite locally, Postgres 16 in CI and production | |
| AI | — | Claude API with streaming and tool use, every step traced |
| Quality | pytest (on SQLite and Postgres), Vitest, ruff, mypy (strict), GitHub Actions | Playwright end-to-end tests |

## Roadmap

- [x] **Phase 1 — Foundation:** monorepo, API with live traces, typed client, web shell, CI
- [x] **Phase 2 — Journey 1 data & training:** census data, SQL traces and metrics, six station endpoints and pages
- [ ] **Phase 3 — Journey 1 experience:** narration, 3D scenes, deep-dive panels
- [ ] **Phase 4 — Flow viewer:** inspect any trace, live or replayed
- [ ] **Phase 5 — Ask Glassbox:** AI assistant with its reasoning visible
- [ ] **Phase 6 — Journeys 2 & 3:** handwritten digits (CNN), review sentiment (embeddings)
- [ ] **Phase 7 — Playground:** train on your own CSV
- [ ] **Phase 8 — Connected projects:** other apps stream their pipelines in
- [ ] **Phase 9 — Polish & launch**

## License

[MIT](LICENSE)
