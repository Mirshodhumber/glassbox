# Architecture

The full target architecture is in the [system design](design/2026-12-15-glassbox-design.md). This page
describes what exists today.

```mermaid
flowchart LR
  subgraph Browser["apps/web — Next.js"]
    LANDING[Landing page<br/>live run]
    JOURNEY[Journey pages<br/>6 stations]
    FLOW[Flow viewer<br/>/runs]
    ASK[Ask page<br/>chat + live trace]
    HOOK[useRunStream<br/>EventSource]
    QUERY[TanStack Query]
    CLIENT["@glassbox/api-client<br/>generated from OpenAPI"]
    LESSONS[/public/lessons<br/>station data as files/]
  end

  subgraph API["apps/api — FastAPI"]
    RUNS["/runs<br/>REST + SSE"]
    JOURNEYS["/journeys<br/>station data"]
    PREDICT["/predict/house-prices"]
    CHAT["/chat<br/>POST → SSE"]
    AGENT[assistant.agent<br/>tool loop, ≤5 model calls]
    TOOLS[4 read-only tools<br/>+ BM25 retrieval]
    GUARD[cost guards<br/>daily budget · per-visitor limit]
    SERVICE[RunsService<br/>caps active runs]
    PIPE[house_prices.pipeline<br/>traced run]
    REF[reference models<br/>shipped trained, or built at start]
    CORE[dataset + model<br/>NumPy]
    TRACER[Tracer]
    BUS[EventBus]
  end

  DB[(SQLite / Postgres<br/>runs · spans · metrics · assistant_usage)]
  CSV[/California housing CSV<br/>1990 census/]
  CLAUDE([Claude API<br/>Sonnet 5.5, streamed])

  LANDING --> CLIENT -- "POST /runs" --> RUNS --> SERVICE --> PIPE --> CORE
  JOURNEY --> LESSONS
  JOURNEYS -. "export_lessons.py" .-> LESSONS
  JOURNEYS --> REF --> CORE
  QUERY --> CLIENT
  CLIENT --> PREDICT --> REF
  CORE --> CSV
  PIPE -- "run.span(...)" --> TRACER --> DB
  TRACER --> BUS -- "GET /runs/{id}/events" --> HOOK
  FLOW --> HOOK
  ASK -- "POST /chat (fetch + SSE parser)" --> CHAT --> GUARD --> AGENT
  AGENT --> CLAUDE
  AGENT --> TOOLS --> REF
  AGENT -- "run.span(...)" --> TRACER
  GUARD --> DB
```

**One set of functions, two callers.** `dataset.py` (load, clean, engineer, split) and `model.py`
(gradient descent, evaluation, explanations) are pure NumPy. The live run calls them while recording
spans; the reference model calls them once with the default settings and feeds the station pages and
predictions. So a station page always shows exactly what a default live run computes.

**Station pages read files, not the API.** The website carries every station's data as JSON exported from
the API, so lessons open while a free API server is asleep; tests fail if the files fall behind
([ADR 0006](adr/0006-lessons-ship-with-the-site.md)). Hosting is described in [deploy.md](deploy.md).

## A live run, step by step

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant P as Pipeline task
  participant T as Tracer
  participant D as Database

  B->>A: POST /api/v1/runs {pipeline: "house-prices", params}
  A->>P: start in background
  P->>T: run.started
  T->>D: save run
  A-->>B: 202 {run_id}
  B->>A: GET /api/v1/runs/{id}/events (SSE)
  A->>D: subscribe, then read stored spans
  A-->>B: replay what already happened
  loop every step
    P->>T: span.started / span.ended
    T->>D: upsert span
    T-->>A: event
    A-->>B: event: span.ended …
  end
  P->>T: run.ended (+ per-epoch metrics)
  T->>D: save metrics, then run
  A-->>B: event: run.ended (stream closes)
```

## Journey 1 — stations and their data

| Station | Endpoint payload (`kind`) | What it holds |
|---|---|---|
| 1. The data | `data` | profile + histogram per column, sample rows, 1,500 points on the map |
| 2. Cleaning | `clean` | each rule with rows before/after, price histogram before/after |
| 3. Features | `features` | per-feature description and correlation with price, scatter of the strongest |
| 4. Training | `train` | parameters, loss per epoch (train and validation), learned weights |
| 5. Evaluation | `evaluate` | MAE / RMSE / R² vs. a "guess the average" baseline, residuals, predicted vs. actual |
| 6. Prediction | `predict` | input ranges, example neighbourhoods with explained prices |

## An answer, step by step

`POST /api/v1/chat` checks the guards (switched on, under today's budget, under the visitor's hourly limit,
fewer than 3 answers running), picks a run id, subscribes to that run's events, and only then starts the
answer as a background task, so not one event is missed. The answer is a `chat` run: `retrieve_docs` finds
the three closest passages of station narration, then each `llm_call` streams Claude's text to the browser as
`answer.delta` events while each `tool: …` span runs a read-only tool on the reference model. When the run
ends its cost, from the reported token usage, is added to the day's ledger. If the visitor leaves, the answer
still finishes and is stored. Details and trade-offs: [ADR 0004](adr/0004-assistant-traced-tool-loop.md).

## Contracts

- **Errors** are RFC 9457 problem details (`application/problem+json`) with a `request_id`.
- **Every response** carries `X-Request-ID`; responses over 1 KB are gzipped (never the SSE stream).
- **Types are shared end to end:** the API's OpenAPI schema is committed in `packages/api-client` and the
  TypeScript client is generated from it. CI regenerates both and fails if they differ.
- **The schema changes only through migrations** ([ADR 0002](adr/0002-sql-trace-storage.md)).

## Limits (public demo safety)

| Limit | Default | Setting |
|---|---|---|
| Runs in progress at once | 3 (then `429`) | `GLASSBOX_MAX_ACTIVE_RUNS` |
| Live runs per visitor | no limit locally, 30 an hour online (then `429` with `Retry-After`) | `GLASSBOX_LIVE_RUNS_PER_HOUR` |
| Runs kept in the database | 200 (oldest finished deleted with their spans and metrics) | `GLASSBOX_MAX_STORED_RUNS` |
| Input/output preview size | 500 characters | — |
| Points in any station payload | 1,500 | — |
| Training params | epochs 1–1,000, learning rate 0.0001–1, pause 0–500 ms | — |
| Prediction inputs | within the range of the cleaned data (else `422`) | — |
| Assistant spend per UTC day | $0.50, then replay mode (`503` on `/chat`) | `GLASSBOX_ASSISTANT_DAILY_BUDGET_USD` |
| Questions per visitor | 10 an hour (then `429` with `Retry-After`) | `GLASSBOX_ASSISTANT_QUESTIONS_PER_HOUR` |
| Answers in progress at once | 3 (then `429`) | `GLASSBOX_ASSISTANT_MAX_ACTIVE` |
| One answer | ≤ 5 model calls, ≤ 1,500 output tokens each, question ≤ 500 characters, ≤ 6 turns of history | `GLASSBOX_ASSISTANT_MAX_TOKENS` |

## What changes next

The planned playground (train on your own CSV) would add uploads. Live events and per-visitor limits live in
one process, which is enough for one API instance; Redis would share them across several.
