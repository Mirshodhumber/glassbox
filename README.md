# Glassbox

[![CI](https://github.com/Mirshodhumber/glassbox/actions/workflows/ci.yml/badge.svg)](https://github.com/Mirshodhumber/glassbox/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

**Watch machine learning happen — step by step.**

### [▶ Open the live site](https://glassbox-ml.vercel.app)

The lessons open straight away. Live training runs on a free server that sleeps when nobody is using it, so the
first run can take about a minute to start. The assistant is switched off there; it needs a model key.

Glassbox is the opposite of a black box. It records every step of a real model — loading data, training,
evaluating, predicting — and streams it to the browser as it runs. Click any step to see what went in,
what came out, and what it measured. Nothing on screen is a pre-made animation.

![A live training run on census data: every step on a timeline, the loss falling, and the prediction explained](docs/assets/live-run.jpg)

> 🚧 **Under active development.** Phases 1–6 are done: three journeys on real data (census tables,
> handwritten digits and children's stories), each traced end to end and explained station by station, a
> language model opened up so every calculation behind each token is on screen, a flow viewer that replays
> any run step by step, and an AI assistant whose every step shows in that same viewer. Next comes the
> playground. Read the
> [system design](docs/design/2026-12-15-glassbox-design.md) and the [architecture notes](docs/architecture.md).

## What works today

- **Real data** — 20,640 California neighbourhoods from the 1990 US Census, cleaned by three documented
  rules, with three engineered features.
- **A real ML pipeline** — linear regression trained by gradient descent in NumPy, scored on held-out data
  against a "just guess the average" baseline (typical error $43k vs. $77k).
- **Live traces** — each step is recorded as a timed span and streamed over Server-Sent Events; a browser that
  joins late gets the full history replayed first. Runs, spans and per-epoch metrics are stored in SQL.
- **A six-station journey** — data, cleaning, features, training, evaluation and prediction. Each station pairs
  a plain-language explanation with a 3D scene drawn from the real data: California as a map of prices,
  cleaning rules sinking the rows they remove, the model's surface tilting into the data epoch by epoch, the
  misses on unseen neighbourhoods, and a prediction built block by block as you move the sliders.
- **Train it live, in 3D** — pick a learning rate and the surface follows the real run as it streams in. Pick
  one that's too big and you watch it diverge, then read why.
- **A second journey: handwritten digits** — 7,000 MNIST digits and a small convolutional network written from
  scratch in NumPy (8 filters, ReLU, max-pooling, 13,610 weights). Untrained it reads 14% of 1,000 unseen test
  digits; after three passes over the training images, 96.5%. Six stations: a digit as the 784 numbers the
  network sees, the average of every digit, one digit traced through every layer in 3D, the filters turning
  from noise into stroke detectors (train it live, or scrub through the reference run), a confusion matrix
  with the mistakes it was surest about, and a pad to draw your own digit and watch it travel through the
  network.
- **A third journey: how a language model writes** — a tiny transformer written from scratch in NumPy (2
  layers, 4 attention heads, 168,576 weights, backpropagation by hand) with its own byte-pair tokenizer,
  trained on 8,000 children's stories from TinyStories. Four stations: the stories; tokens, where any text
  splits merge by merge; learning, where the writing goes from one repeated word to whole sentences as the
  held-out loss falls from 6.95 to 2.51; and **the engine**. Type the start of a story and follow each new
  token through all 16 parts: the embedding, each attention head reading the earlier tokens, 256
  feed-forward neurons, the score of every one of the 1,024 tokens, and the random draw that picks one. Every
  number is the model's own, computed on the server and replayed slowly
  ([ADR 0005](docs/adr/0005-token-engine-ships-trained-weights.md)).
- **Go deeper** — every station has the math (typeset with KaTeX) and the exact code that runs it, excerpted
  from this repo. A test fails if an excerpt stops matching its file
  ([ADR 0003](docs/adr/0003-narration-in-mdx.md)).
- **Works without 3D** — phones, browsers without WebGL and anyone who asks get a 2D chart instead, and
  three.js is never downloaded. Every scene has a text description, and nothing auto-rotates for people who
  prefer reduced motion.
- **A flow viewer for every run** — `/runs` lists recent runs; open one to see its steps as a flow or a
  timeline, replay it on its recorded timing (1×, 4×, 10×, or drag to any moment), or watch it live while it
  runs. Click a step for its timing, input, output and measurements; the step stays in the URL so it can be
  shared.
- **Ask Glassbox** — `/ask` is an assistant that knows every journey. While its answer streams in, every step
  it takes appears beside the chat: the passages it looked up, each call to Claude with its tokens and cost,
  and each tool it ran on the real trained model (a station's numbers, a run's results, or a price broken into
  parts). Every answer is saved as a run, so it can be replayed in the flow viewer
  ([ADR 0004](docs/adr/0004-assistant-traced-tool-loop.md)).
- **Cost guards for a public demo** — a daily dollar budget kept in SQL, 10 questions an hour per visitor,
  3 answers at once, read-only tools with validated inputs. Past the budget, the page switches to replaying
  answers recorded from the real assistant.
- **Typed end to end** — the TypeScript client is generated from the API's OpenAPI schema, and CI fails if they
  drift apart.
- **Built to be public** — RFC 9457 error responses, request IDs, CORS, gzip, input bounds, limits on
  concurrent, stored and per-visitor runs. Lessons ship with the site, so they open even while a free API
  server is asleep ([ADR 0006](docs/adr/0006-lessons-ship-with-the-site.md)).

<img src="docs/assets/journey-train-3d.png" width="490" alt="Station 4 in 3D: training neighbourhoods as dots and the model's predicted surface tilting through them, with an epoch scrubber and live-training controls">

<img src="docs/assets/digits-draw.png" width="300" alt="Station 6 of the digits journey: a 4 drawn on the pad, read by the network as 4, more than 99.9% sure, beside the 28 by 28 image it actually reads">

<img src="docs/assets/token-engine.png" width="700" alt="The token engine: the machine's sixteen parts in four columns beside the selected part, Layer 2 attention, showing how much each of four heads read each earlier token">

<img src="docs/assets/flow-viewer.png" width="490" alt="The flow viewer: a finished run's steps in order, a replay bar, and the evaluate step selected showing its measurements">

## The idea: everything is a trace

Training a model, making a prediction, answering a question — all of them produce the same thing: a **run**
made of nested **spans**, each with timing, inputs, outputs and metrics
([ADR 0001](docs/adr/0001-everything-is-a-trace.md)). One viewer draws any of them. A training run:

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

And an answer from the assistant, in the same format:

```text
Run "Answer: What would a home near San Francisco cost…"   ok   3.7 s
├── retrieve_docs                retrieval  3 passages
├── llm_call 1                   llm        asks for explain_prediction
├── tool: explain_prediction     tool
│   └── model.predict            predict    the real model's price, in parts
└── llm_call 2                   llm        writes the answer · tokens and cost recorded
```

And the token engine writing eight tokens, each its own span:

```text
Run "Write: The little dog"                              ok   0.14 s
├── tokenize                     data     3 tokens
├── read prompt                  predict  199,552 multiply-adds
├── token 1                      predict  picked " was" · 14%
├── token 2                      predict  picked " very" · 23%
├── …
└── token 8                      predict  picked " the" · 88%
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

**Live answers on the Ask page** need Claude API credentials on the API's machine: run `ant auth login`, or
set `ANTHROPIC_API_KEY`, before starting the API. Without them the assistant reports itself as off and the
rest of the site works as usual. To record the answers replay mode plays, start the API with credentials and
run `uv run python scripts/record_showcase.py` from `apps/api` (a few cents in total), then commit
`src/glassbox_api/assistant/showcase.json`. Settings are environment variables prefixed `GLASSBOX_`, for
example `GLASSBOX_ASSISTANT_DAILY_BUDGET_USD` (default 0.50).

**Hosting it** on Vercel and Render, step by step: [docs/deploy.md](docs/deploy.md).

## Checks

```bash
cd apps/api && uv run pytest && uv run ruff check . && uv run mypy src   # API
npm test -w @glassbox/web && npm run typecheck -w @glassbox/web          # Web
npm run api:schema                                                       # regenerate the typed client

# After changing the digits model, then after changing what any station shows (from apps/api):
uv run python scripts/train_digits_reference.py
uv run python scripts/export_lessons.py ../web/public/lessons
```

## Project structure

```text
glassbox/
├── apps/
│   ├── api/            FastAPI backend: journeys (data, model, stations), assistant, tracing, SQL, REST + SSE
│   └── web/            Next.js frontend: live run, flow viewer, journey stations, 3D scenes, Ask page
├── packages/
│   └── api-client/     TypeScript client generated from the API's OpenAPI schema
├── content/            the narration for every station (MDX), compiled into the pages at build time
├── infra/              docker-compose
├── docs/               design, architecture, decisions (ADRs), plans
└── .github/workflows/  CI: lint, types, tests, contract check, Docker build
```

## Stack

| Layer | Today | Planned |
|---|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS, TanStack Query, React Three Fiber (three.js) | |
| Content | MDX narration, KaTeX for math, Shiki for code | |
| Backend | FastAPI, Pydantic v2, NumPy, SQLAlchemy 2, Alembic | scikit-learn, PyTorch, pgvector, Redis |
| Data | SQLite by default; the same tests also run on Postgres 16 in CI | |
| AI | Claude API (Sonnet 5.5) with streaming and tool use, BM25 retrieval, every step traced | pgvector embeddings |
| Quality | pytest (on SQLite and Postgres), Vitest, ruff, mypy (strict), GitHub Actions | Playwright end-to-end tests |

## Roadmap

- [x] **Phase 1 — Foundation:** monorepo, API with live traces, typed client, web shell, CI
- [x] **Phase 2 — Journey 1 data & training:** census data, SQL traces and metrics, six station endpoints and pages
- [x] **Phase 3 — Journey 1 experience:** narration, 3D scenes, live training in 3D, deep-dive panels
- [x] **Phase 4 — Flow viewer:** inspect any trace, live or replayed
- [x] **Phase 5 — Ask Glassbox:** AI assistant with every step visible, cost guards, replay mode
- [x] **Phase 6 — Journeys 2 & 3**
  - [x] handwritten digits: a convolutional network in NumPy, six stations, draw your own
  - [x] the token engine: a tiny transformer in NumPy, every calculation behind every token (in place of the
        planned review-sentiment journey)
- [ ] **Phase 7 — Playground:** train on your own CSV
- [ ] **Phase 8 — Connected projects:** other apps stream their pipelines in
- [ ] **Phase 9 — Polish & launch**

## License

[MIT](LICENSE)
