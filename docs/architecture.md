# Architecture (Phase 2)

The full target architecture is in the [system design](design/2026-12-15-glassbox-design.md). This page
describes what exists today.

```mermaid
flowchart LR
  subgraph Browser["apps/web — Next.js"]
    LANDING[Landing page<br/>live run]
    JOURNEY[Journey pages<br/>6 stations]
    HOOK[useRunStream<br/>EventSource]
    QUERY[TanStack Query]
    CLIENT["@glassbox/api-client<br/>generated from OpenAPI"]
  end

  subgraph API["apps/api — FastAPI"]
    RUNS["/runs<br/>REST + SSE"]
    JOURNEYS["/journeys<br/>station data"]
    PREDICT["/predict/house-prices"]
    SERVICE[RunsService<br/>caps active runs]
    PIPE[house_prices.pipeline<br/>traced run]
    REF[reference model<br/>built once per process]
    CORE[dataset + model<br/>NumPy]
    TRACER[Tracer]
    BUS[EventBus]
  end

  DB[(SQLite / Postgres<br/>runs · spans · metrics)]
  CSV[/California housing CSV<br/>1990 census/]

  LANDING --> CLIENT -- "POST /runs" --> RUNS --> SERVICE --> PIPE --> CORE
  JOURNEY --> QUERY --> CLIENT --> JOURNEYS --> REF --> CORE
  CLIENT --> PREDICT --> REF
  CORE --> CSV
  PIPE -- "run.span(...)" --> TRACER --> DB
  TRACER --> BUS -- "GET /runs/{id}/events" --> HOOK
```

**One set of functions, two callers.** `dataset.py` (load, clean, engineer, split) and `model.py`
(gradient descent, evaluation, explanations) are pure NumPy. The live run calls them while recording
spans; the reference model calls them once with the default settings and feeds the station pages and
predictions. So a station page always shows exactly what a default live run computes.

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
| Runs kept in the database | 200 (oldest finished deleted with their spans and metrics) | `GLASSBOX_MAX_STORED_RUNS` |
| Input/output preview size | 500 characters | — |
| Points in any station payload | 1,500 | — |
| Training params | epochs 1–1,000, learning rate 0.0001–1, pause 0–500 ms | — |
| Prediction inputs | within the range of the cleaned data (else `422`) | — |

## What changes next

Phase 3 turns the station pages into the full experience: narration, 3D scenes, a live training view
and deep-dive panels. Redis (live events across instances, rate limits) arrives with the assistant in
Phase 5.
