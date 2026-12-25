# Glassbox

[![CI](https://github.com/Mirshodhumber/glassbox/actions/workflows/ci.yml/badge.svg)](https://github.com/Mirshodhumber/glassbox/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

**A tiny cousin of ChatGPT that you can see inside.**

### [Open the live site](https://glassbox-ml.vercel.app)

You see a sentence with its last word missing, and you guess it. Then the cover comes off the box, and ten
short steps show how a real language model makes the same guess. No maths, no sign-up. The model runs in your
browser, so every number on the page is its own.

![Step 5 of the tour: a glass box holding the sentence "Lily was scared. Her mom gave her a big", with a bar under each word showing how much the machine looks back at it, and its best guesses below](docs/assets/tour-looks-back.jpg)

## Take the tour

1. **What comes next?** Guess the missing word yourself.
2. **It gives every word a chance.** See where your guess landed.
3. **It cuts words into pieces.** Type your name and watch it split.
4. **Every piece becomes 64 numbers.** Words used in the same way end up with similar ones.
5. **It looks back.** Cover a word and see the guess change.
6. **It makes up its mind.** Stop the machine halfway and ask what it thinks so far.
7. **It picks one.** Turn the dial from careful to wild.
8. **Then it does it all again.** One piece at a time, it writes a story.
9. **How it learned.** Drag through its training, from "time time time" to whole sentences.
10. **How ChatGPT is different.** The same steps, about a million times bigger.

"See the real numbers" under each step has the detail, and most steps link to the code that does the work.

## Other machines

- **It draws from a word.** Nine steps in the same glass box as the tour. Tell it a number and watch it clean a
  handwritten one out of static, steered by your words, then give it fewer and fewer stops beside a twin trained with
  the 2020 recipe. With one stop the newer recipe's drawings come out 100 times in 100; the 2020 one's, none.

The rest are six steps each on real data, with a 3D view and the maths and code one click deeper.

- **It reads handwriting.** Draw a digit and follow it through a small convolutional network: 8 filters,
  13,610 weights, 96.5% of 1,000 unseen test digits read correctly.
- **It guesses house prices.** 20,640 California neighbourhoods from the 1990 census. Typical miss $43k, against
  $77k for always guessing the average. Pick a step size that's too big and watch it break.
- **The word machine, part by part.** The tour's model with nothing left out: all 16 parts, for every token.

<img src="docs/assets/digits-network.jpg" width="430" alt="A handwritten 7 on its way through the network in 3D: the picture, eight pattern maps, smaller maps, and a tall bar at 7"> <img src="docs/assets/engine.jpg" width="430" alt="The word machine part by part: sixteen parts in four columns, and the numbers inside the one selected">

## For engineers

- **Four models written from scratch in NumPy**, with their training: linear regression by gradient descent, a
  convolutional network, a transformer (2 layers, 4 heads, 168,576 weights, backpropagation by hand) with its
  own byte-pair tokenizer, trained on 8,000 children's stories, and a text-to-picture network (734,992 weights)
  trained twice, once with the 2020 diffusion recipe and once with flow matching, steered by classifier-free
  guidance ([design and sources](docs/design/2026-12-25-picture-machine.md)).
- **The transformer and both picture models also run in TypeScript, in the browser.** Tests hold them to the Python
  originals: the same tokens and probabilities within 0.001, and the same drawings to 0.0001 per pixel
  ([ADR 0007](docs/adr/0007-the-model-runs-in-the-browser.md)).
- **Everything is a trace.** Each step of a run is a timed span, stored in SQL and streamed over Server-Sent
  Events. `/runs` replays any of them ([ADR 0001](docs/adr/0001-everything-is-a-trace.md)).
- **Typed end to end.** The TypeScript client is generated from the API's OpenAPI schema, and CI fails if they
  drift apart.
- **The words are tested too.** Code excerpts on the site must match their files
  ([ADR 0003](docs/adr/0003-narration-in-mdx.md)), and lesson data must match what the models produce.
- **An assistant whose every step shows.** `/ask` streams its answer beside the passages it found, each model
  call with tokens and cost, and each tool it ran ([ADR 0004](docs/adr/0004-assistant-traced-tool-loop.md)). It has
  a daily budget and is switched off on the live site, because it needs a model key.
- **Built for the public.** RFC 9457 errors, request IDs, input bounds, limits per visitor. The tour and lessons
  work while the free API server sleeps ([ADR 0006](docs/adr/0006-lessons-ship-with-the-site.md)); live training
  can take about a minute to wake it.
- **Works for everyone.** Keyboard, screen readers, phones, light and dark, reduced motion. Every 3D scene has a
  2D version and a description in words.

More: [system design](docs/design/2026-12-15-glassbox-design.md),
[visual design](docs/design/2026-12-22-visual-redesign.md), [the picture machine](docs/design/2026-12-25-picture-machine.md),
[architecture](docs/architecture.md).

## What a trace looks like

Training a model, making a prediction and answering a question all produce the same thing: a **run** made of
nested **spans**, each with timing, inputs, outputs and metrics. One viewer draws any of them. A training run:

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
# 1. API: http://localhost:8000/docs (creates a SQLite database and migrates it on startup)
cd apps/api
uv sync
uv run uvicorn glassbox_api.main:app --reload

# 2. Web: http://localhost:3000 (in a second terminal, from the repo root)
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

# After changing the language model, or training the picture models again:
uv run python scripts/train_picture_models.py     # picture models only, about 6 minutes
uv run python scripts/export_browser_model.py ../web
```

## Project structure

```text
glassbox/
├── apps/
│   ├── api/            FastAPI backend: journeys (data, model, stations), assistant, tracing, SQL, REST + SSE
│   └── web/            Next.js frontend: the tour and its in-browser model, lessons, 3D scenes, run viewer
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

- [x] **Phase 1: Foundation:** monorepo, API with live traces, typed client, web shell, CI
- [x] **Phase 2: Journey 1 data & training:** census data, SQL traces and metrics, six station endpoints and pages
- [x] **Phase 3: Journey 1 experience:** narration, 3D scenes, live training in 3D, deep-dive panels
- [x] **Phase 4: Flow viewer:** inspect any trace, live or replayed
- [x] **Phase 5: Ask Glassbox:** AI assistant with every step visible, cost guards, replay mode
- [x] **Phase 6: Journeys 2 & 3**
  - [x] handwritten digits: a convolutional network in NumPy, six stations, draw your own
  - [x] the token engine: a tiny transformer in NumPy, every calculation behind every token (in place of the
        planned review-sentiment journey)
  - [x] the picture machine: text to picture, two recipes side by side, running in the browser
- [x] **Redesign:** a ten-step tour for people outside tech, with the model running in the browser
- [ ] **Phase 7: Playground:** train on your own CSV
- [ ] **Phase 8: Connected projects:** other apps stream their pipelines in
- [ ] **Phase 9: Polish and launch**

## License

[MIT](LICENSE)
