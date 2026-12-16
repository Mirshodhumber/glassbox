# Architecture (Phase 1)

The full target architecture is in the [system design](design/2026-12-15-glassbox-design.md). This page
describes what exists today.

```mermaid
flowchart LR
  subgraph Browser["apps/web — Next.js"]
    PAGE[Landing page]
    VIEWER[TraceViewer]
    HOOK[useRunStream<br/>EventSource]
    CLIENT["@glassbox/api-client<br/>generated from OpenAPI"]
  end

  subgraph API["apps/api — FastAPI"]
    ROUTES["/api/v1/runs<br/>REST + SSE"]
    SERVICE[RunsService<br/>caps active runs]
    PIPE[linear_regression<br/>NumPy]
    TRACER[Tracer]
    STORE[(InMemoryTraceStore<br/>bounded)]
    BUS[EventBus]
  end

  PAGE --> CLIENT -- "POST /runs" --> ROUTES --> SERVICE --> PIPE
  PIPE -- "run.span(...)" --> TRACER
  TRACER --> STORE
  TRACER --> BUS
  BUS -- "GET /runs/{id}/events" --> HOOK --> VIEWER
```

## A live run, step by step

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant P as Pipeline task
  participant T as Tracer + store + bus

  B->>A: POST /api/v1/runs {pipeline, params}
  A->>P: start in background
  P->>T: run.started
  A-->>B: 202 {run_id}
  B->>A: GET /api/v1/runs/{id}/events (SSE)
  A->>T: subscribe, then read stored spans
  A-->>B: replay what already happened
  loop every step
    P->>T: span.started / span.ended
    T-->>A: event
    A-->>B: event: span.ended …
  end
  P->>T: run.ended
  A-->>B: event: run.ended (stream closes)
```

## Contracts

- **Errors** are RFC 9457 problem details (`application/problem+json`) with a `request_id`.
- **Every response** carries `X-Request-ID`.
- **Types are shared end to end:** the API's OpenAPI schema is committed in `packages/api-client` and the
  TypeScript client is generated from it. CI regenerates both and fails if they differ, so an API change
  that would break the frontend fails the build.

## Limits (public demo safety)

| Limit | Default | Setting |
|---|---|---|
| Runs in progress at once | 3 (then `429`) | `GLASSBOX_MAX_ACTIVE_RUNS` |
| Runs kept in memory | 200 (oldest finished dropped) | `GLASSBOX_MAX_STORED_RUNS` |
| Input/output preview size | 500 characters | — |
| Pipeline params | epochs 1–500, samples 50–2000, learning rate 0.0001–1 | — |

## What changes next

Phase 2 replaces the in-memory store with Postgres and the event bus with Redis pub/sub, behind the same
methods, so the routes and the frontend do not change.
