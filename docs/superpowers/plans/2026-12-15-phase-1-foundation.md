# Phase 1 — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working monorepo where the FastAPI backend runs a small, real ML pipeline, records every step as a trace, streams it live over SSE, and a Next.js page draws that trace as it happens.

**Architecture:** `apps/api` (FastAPI) owns tracing: a `Tracer` writes `Run`/`Span` records to a `TraceStore` (in-memory for now; Postgres in Phase 2) and publishes events on an in-process `EventBus`; SSE forwards them. `apps/web` (Next.js App Router) consumes a TypeScript client generated from the API's OpenAPI schema (`packages/api-client`). CI checks both apps and fails if the committed schema drifts from the code.

**Tech Stack:** Python 3.12, uv, FastAPI, Pydantic v2, pydantic-settings, numpy, pytest, httpx, ruff, mypy · Node 22, npm workspaces, Next.js (App Router), TypeScript strict, Tailwind CSS, openapi-typescript, openapi-fetch, Vitest · GitHub Actions, Docker.

**Spec:** `docs/design/2026-12-15-glassbox-design.md` (§5 traces, §6 architecture, §7 data model, §8 API, §13 layout, §14 Phase 1).

## Global Constraints

- All API routes under `/api/v1`; OpenAPI served at `/docs` and `/openapi.json`.
- Errors use RFC 9457 problem details, media type `application/problem+json`, and carry `request_id`.
- Every response has an `X-Request-ID` header (echo the client's if sent, else generate).
- Span types exactly: `data`, `train`, `eval`, `predict`, `retrieval`, `llm`, `tool`. Run kinds exactly: `train`, `predict`, `chat`, `external`.
- Previews are truncated — never whole datasets — max 500 characters.
- Visuals are driven by real runs only; no fake animation data.
- Secrets only in environment variables (`GLASSBOX_*`); nothing secret in the repo.
- Conventional commit messages.

## Review Focus

1. A browser opens the SSE stream **after** the run finished → it gets the whole trace replayed, then `run.ended`, then the stream closes (no hang).
2. An unknown run id on any `/runs/{id}*` route → 404 problem details, not a 500 or an empty 200.
3. Bad pipeline params (`epochs: 0`, `learning_rate: -1`, unknown pipeline) → 422 problem details naming the field.
4. A public visitor spams `POST /runs` → at most 3 runs active at once (429 after), and the store keeps at most 200 runs (oldest evicted).
5. A step raises mid-run → that span and the run end with status `error`, the error message is recorded, and SSE still ends with `run.ended`.

---

### Task 1: Repo skeleton and API app shell

**Files:**
- Create: `README.md`, `LICENSE` (MIT), `.gitignore`, `.editorconfig`, `package.json` (npm workspaces: `apps/web`, `packages/*`)
- Create: `apps/api/pyproject.toml`, `apps/api/.python-version` (`3.12`), `apps/api/src/glassbox_api/{__init__,main,config,middleware,errors}.py`, `apps/api/src/glassbox_api/routes/{__init__,health}.py`
- Test: `apps/api/tests/conftest.py`, `apps/api/tests/test_health.py`, `apps/api/tests/test_errors.py`

**Interfaces:**
- Produces: `create_app(settings: Settings | None = None) -> FastAPI`; module-level `app`.
- Produces: `Settings` (env prefix `GLASSBOX_`): `environment: str = "local"`, `cors_origins: list[str] = ["http://localhost:3000"]`, `max_active_runs: int = 3`, `max_stored_runs: int = 200`.
- Produces: `problem(status: int, title: str, detail: str | None = None, **extra) -> JSONResponse`.
- Produces: test fixture `client` (httpx `AsyncClient` over ASGI) and `app` in `conftest.py`.

- [ ] **Step 1: Tests** — `test_health_ok`: `GET /api/v1/health` → 200, `{"status": "ok", "version": <package version>}`. `test_ready_ok`: `GET /api/v1/ready` → 200, `status == "ready"`. `test_request_id_echoed`: send `X-Request-ID: abc123` → same header back. `test_request_id_generated`: no header → 32-char hex header. `test_404_is_problem_json`: `GET /api/v1/nope` → 404, content type `application/problem+json`, body has `title`, `status == 404`, `request_id`.
- [ ] **Step 2: Run** `uv run pytest` — FAIL (no app).
- [ ] **Step 3: Implement** app factory, settings, request-ID middleware (contextvar), exception handlers for `StarletteHTTPException`, `RequestValidationError` (422 with `errors` list of `{loc, msg}`) and `Exception` (500, no internals leaked), CORS from settings.
- [ ] **Step 4: Run** `uv run pytest && uv run ruff check . && uv run mypy src` — PASS.
- [ ] **Step 5: Commit** `feat(api): app shell with health checks, request IDs and problem details`.

### Task 2: Trace model, store and recorder

**Files:**
- Create: `apps/api/src/glassbox_api/tracing/{__init__,models,preview,store,events,recorder}.py`
- Test: `apps/api/tests/tracing/test_preview.py`, `test_store.py`, `test_recorder.py`

**Interfaces:**
- Produces (`models.py`): `SpanType`, `RunKind`, `Status` (`running`, `ok`, `error`) as `StrEnum`; `Span` (`id, run_id, parent_id, name, type, status, started_at, ended_at, duration_ms, attributes: dict[str, JsonValue], input_preview, output_preview, error`); `Run` (`id, kind, name, status, params, started_at, ended_at, duration_ms, span_count`); `Trace` (`run: Run, spans: list[Span]`); `TraceEvent` (`type: Literal["run.started","span.started","span.ended","run.ended"], run_id, span: Span | None, run: Run | None`).
- Produces (`preview.py`): `make_preview(value: object, limit: int = 500) -> str | None` — `None` for `None`; JSON with `default=str`; cut to `limit` with trailing `…`.
- Produces (`store.py`): `InMemoryTraceStore(max_runs: int)` with async `save_run(run)`, `get_run(run_id) -> Run | None`, `list_runs(limit: int) -> list[Run]` (newest first), `save_span(span)`, `get_spans(run_id) -> list[Span]` (by `started_at`); evicts oldest run and its spans past `max_runs`.
- Produces (`events.py`): `EventBus` with `subscribe(run_id) -> AsyncIterator[TraceEvent]` (async context manager yielding a queue-backed iterator) and `publish(event: TraceEvent) -> None`.
- Produces (`recorder.py`): `Tracer(store, bus)`; `tracer.run(kind, name, params) -> AsyncContextManager[RunHandle]`; `RunHandle.span(name, type, input=None) -> AsyncContextManager[SpanHandle]`; `SpanHandle.set_output(value)`, `SpanHandle.set_attribute(key, value)`. Nesting via a contextvar holding the current span id.

- [ ] **Step 1: Tests** — preview: `None → None`, short dict round-trips, 10 000-item list → length ≤ 500 and ends with `…`. Store: newest-first listing; with `max_runs=2` a third run evicts the first and its spans. Recorder: a run with outer span containing inner span → inner `parent_id == outer.id`, both `ok`, `duration_ms ≥ 0`, run `span_count == 2`; an exception inside a span → span `error` with message, run `error`, exception re-raised; events received by a subscriber arrive in order `run.started, span.started, span.started, span.ended, span.ended, run.ended`.
- [ ] **Step 2: Run** `uv run pytest tests/tracing` — FAIL.
- [ ] **Step 3: Implement** the modules above.
- [ ] **Step 4: Run** full test suite + ruff + mypy — PASS.
- [ ] **Step 5: Commit** `feat(api): trace model with nested spans, bounded store and event bus`.

### Task 3: Demo pipeline and runs API (incl. SSE)

**Files:**
- Create: `apps/api/src/glassbox_api/pipelines/{__init__,linear_regression}.py`, `apps/api/src/glassbox_api/routes/runs.py`, `apps/api/src/glassbox_api/runs_service.py`
- Test: `apps/api/tests/test_pipeline.py`, `apps/api/tests/test_runs_api.py`

**Interfaces:**
- Consumes: `Tracer`, `InMemoryTraceStore`, `EventBus`, `Settings.max_active_runs`.
- Produces: `LinearRegressionParams` (`epochs: int` 1–500 default 60, `learning_rate: float` 0.0001–1.0 default 0.1, `samples: int` 50–2000 default 300, `seed: int` default 42).
- Produces: `async run_linear_regression(run: RunHandle, params) -> dict` — spans in order: `load_data` (data), `split` (data), `scale_features` (data), `train` (train) with one child `epoch` span every `max(1, epochs // 10)` epochs carrying `loss`, `evaluate` (eval: `mae`, `r2`), `predict_example` (predict). Synthetic housing data from a seeded numpy RNG (size m², rooms, age → price); batch gradient descent; returns `{"r2", "mae", "weights"}`.
- Produces routes: `POST /api/v1/runs` body `{"pipeline": "linear-regression", "params": {...}}` → 202 `{"run_id"}` (429 problem when active runs ≥ max); `GET /api/v1/runs?limit=20` → `list[Run]`; `GET /api/v1/runs/{id}` → `Run`; `GET /api/v1/runs/{id}/trace` → `Trace`; `GET /api/v1/runs/{id}/events` → `text/event-stream`, each message `event: <type>` + `data: <TraceEvent JSON>`.

- [ ] **Step 1: Tests** — pipeline: same seed → same metrics; `r2 > 0.8` with defaults; epoch spans carry decreasing `loss` (first > last). API: POST then poll `/runs/{id}` until not running (≤ 5 s) → `ok`, trace has the six top-level span names in order; POST `{"pipeline":"nope"}` → 422; `epochs: 0` → 422 naming `epochs`; `GET /runs/<random uuid>` and `/trace` and `/events` → 404 problem; SSE after completion replays and ends with `run.ended`; with `max_active_runs=1` and a run held open, a second POST → 429.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** `RunsService` (holds tracer, active-run set, starts pipelines as `asyncio` tasks, keeps task references); SSE subscribes **before** reading stored spans, replays stored spans, then forwards live events, de-duplicating by `(event type, span id)`, stopping after `run.ended`.
- [ ] **Step 4: Run** full suite + ruff + mypy — PASS. Manually: `uv run uvicorn glassbox_api.main:app` and `curl -N` the events of a fresh run.
- [ ] **Step 5: Commit** `feat(api): linear-regression demo pipeline and runs API with live SSE`.

### Task 4: OpenAPI export and generated TypeScript client

**Files:**
- Create: `apps/api/scripts/export_openapi.py`, `packages/api-client/{package.json,openapi.json,src/schema.d.ts,src/index.ts}`

**Interfaces:**
- Produces: `packages/api-client` exporting `createGlassboxClient(baseUrl: string)` (openapi-fetch `createClient<paths>`) and type aliases `Run`, `Span`, `Trace`, `TraceEvent`, `SpanType` from `components["schemas"]`.
- Produces: root script `npm run api:schema` = export schema + run openapi-typescript.

- [ ] **Step 1:** Write the export script (writes sorted, 2-space JSON).
- [ ] **Step 2:** Generate; `npx tsc --noEmit -p packages/api-client` — PASS.
- [ ] **Step 3: Commit** `feat(client): typed API client generated from OpenAPI`.

### Task 5: Web app shell and live trace viewer

**Files:**
- Create: `apps/web` (create-next-app: TypeScript, Tailwind, ESLint, App Router, `src/`), `src/lib/trace.ts`, `src/lib/trace.test.ts`, `src/hooks/useRunStream.ts`, `src/components/trace/{TraceViewer,SpanDetails}.tsx`, `src/components/site/{Nav,Footer}.tsx`, `src/app/page.tsx`, `src/app/layout.tsx`
- Config: `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`)

**Interfaces:**
- Consumes: `createGlassboxClient`, `Span`, `Run`, `TraceEvent`.
- Produces (`lib/trace.ts`): `buildSpanTree(spans: Span[]) -> SpanNode[]` (`SpanNode = Span & { children: SpanNode[]; depth: number }`, children ordered by `started_at`, orphans become roots); `flattenTree(nodes) -> SpanNode[]` (depth-first); `timelineBar(span, runStartMs, runEndMs) -> { leftPct: number; widthPct: number }` (running spans extend to `runEndMs`; width ≥ 0.5).
- Produces (`useRunStream`): `useRunStream(runId: string | null) -> { run: Run | null; spans: Span[]; status: "idle" | "streaming" | "done" | "error" }`, upserting spans by id.

- [ ] **Step 1: Tests (Vitest)** — tree nests child under parent and sets depth; orphan becomes root; flatten order is depth-first; `timelineBar` for a span covering the whole run → `{0, 100}`; zero-length span → width 0.5.
- [ ] **Step 2: Run** `npm test -w apps/web` — FAIL.
- [ ] **Step 3: Implement** lib, hook, viewer (waterfall rows: indent by depth, type colour, live duration, status dot; click row → `SpanDetails` with input/output previews and attributes; keyboard accessible), landing page (hero, "Run the pipeline" button → POST then stream, sections "What you're seeing" and "How it's built").
- [ ] **Step 4: Run** `npm run lint -w apps/web && npx tsc --noEmit -p apps/web && npm test -w apps/web && npm run build -w apps/web` — PASS. Manually: both servers running, click the button, watch spans appear.
- [ ] **Step 5: Commit** `feat(web): landing page with live trace viewer`.

### Task 6: CI, Docker and docs

**Files:**
- Create: `.github/workflows/ci.yml`, `apps/api/Dockerfile`, `apps/api/.dockerignore`, `infra/docker-compose.yml`, `docs/adr/0001-everything-is-a-trace.md`, `docs/architecture.md`
- Modify: `README.md`

- [ ] **Step 1:** CI jobs: `api` (setup-uv, `uv sync --frozen`, ruff check, ruff format --check, mypy, pytest), `contract` (export schema + generate types, `git diff --exit-code packages/api-client`), `web` (Node 22, `npm ci`, lint, typecheck, test, build).
- [ ] **Step 2:** Dockerfile (python:3.12-slim, uv, non-root user, `uvicorn` on `$PORT` default 8000); compose runs `api` on 8000.
- [ ] **Step 3:** README: what it is, status badge, screenshot, architecture diagram, run locally (two commands), roadmap with Phase 1 ticked.
- [ ] **Step 4:** Push branch, CI green.
- [ ] **Step 5: Commit** `ci: lint, type-check, test and contract jobs; docs: architecture and ADR`.
