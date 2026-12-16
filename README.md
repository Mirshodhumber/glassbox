# Glassbox

[![CI](https://github.com/Mirshodhumber/glassbox/actions/workflows/ci.yml/badge.svg)](https://github.com/Mirshodhumber/glassbox/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

**Watch machine learning happen — step by step.**

Glassbox is the opposite of a black box. It records every step of a real model — loading data, training,
evaluating, predicting — and streams it to the browser as it runs. Click any step to see what went in,
what came out, and what it measured. Nothing on screen is a pre-made animation.

![A live training run: every step on a timeline, the loss falling, and the prediction explained](docs/assets/live-run.jpg)

> 🚧 **Under active development.** Phase 1 (foundation) is complete on the
> [`feat/phase-1-foundation`](https://github.com/Mirshodhumber/glassbox/tree/feat/phase-1-foundation) branch.
> Read the [system design](docs/design/2026-12-15-glassbox-design.md) and the
> [architecture notes](docs/architecture.md).

## What works today

- **A real ML pipeline** — linear regression on generated housing data, trained by gradient descent in NumPy.
- **Live traces** — each step is recorded as a timed span and streamed over Server-Sent Events; a browser that
  joins late gets the full history replayed first.
- **An explained prediction** — the price of an example house, broken down into how much each feature pushed
  it up or down.
- **Typed end to end** — the TypeScript client is generated from the API's OpenAPI schema, and CI fails if they
  drift apart.
- **Built to be public** — RFC 9457 error responses, request IDs, CORS, limits on concurrent and stored runs.

## The idea: everything is a trace

Training a model, making a prediction, answering a question — all of them produce the same thing: a **run**
made of nested **spans**, each with timing, inputs, outputs and metrics
([ADR 0001](docs/adr/0001-everything-is-a-trace.md)). One viewer draws any of them.

```text
Run "Predict house prices · linear regression"        ok   720 ms
├── load_data          data      9 ms   300 rows
├── split              data      3 ms   240 train / 60 test
├── scale_features     data      3 ms
├── train              train   698 ms   final loss 0.044
│   ├── epoch 1        train            loss 0.998
│   ├── …
│   └── epoch 60       train            loss 0.044
├── evaluate           eval     <1 ms   R² 0.95
└── predict_example    predict  <1 ms   $309,926
```

## Run it locally

Requirements: Python 3.12 with [uv](https://docs.astral.sh/uv/), and Node.js 20+.

```bash
# 1. API — http://localhost:8000/docs
cd apps/api
uv sync
uv run uvicorn glassbox_api.main:app --reload

# 2. Web — http://localhost:3000 (in a second terminal, from the repo root)
npm install
npm run dev:web
```

Or run the API in Docker: `docker compose -f infra/docker-compose.yml up --build`.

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
│   ├── api/            FastAPI backend: tracing, pipelines, REST + SSE
│   └── web/            Next.js frontend: live trace viewer
├── packages/
│   └── api-client/     TypeScript client generated from the API's OpenAPI schema
├── infra/              docker-compose
├── docs/               design, architecture, decisions (ADRs), plans
└── .github/workflows/  CI: lint, types, tests, contract check, Docker build
```

## Stack

| Layer | Today | Planned |
|---|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS | React Three Fiber for 3D stations |
| Backend | FastAPI, Pydantic v2, NumPy | scikit-learn, PyTorch, Postgres + pgvector, Redis |
| AI | — | Claude API with streaming and tool use, every step traced |
| Quality | pytest, Vitest, ruff, mypy (strict), GitHub Actions | Playwright end-to-end tests |

## Roadmap

- [x] **Phase 1 — Foundation:** monorepo, API with live traces, typed client, web shell, CI
- [ ] **Phase 2–3 — Journey 1:** predict house prices, six interactive 3D stations
- [ ] **Phase 4 — Flow viewer:** inspect any trace, live or replayed
- [ ] **Phase 5 — Ask Glassbox:** AI assistant with its reasoning visible
- [ ] **Phase 6 — Journeys 2 & 3:** handwritten digits (CNN), review sentiment (embeddings)
- [ ] **Phase 7 — Playground:** train on your own CSV
- [ ] **Phase 8 — Connected projects:** other apps stream their pipelines in
- [ ] **Phase 9 — Polish & launch**

## License

[MIT](LICENSE)
