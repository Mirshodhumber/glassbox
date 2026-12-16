# Phase 4 — Flow viewer — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One viewer that opens any run (live or finished), draws its steps as a flow and as a
timeline, replays finished runs on their real timing, and lets you click any step to inspect it.

**Architecture:** Every run already produces a stored trace (ADR 0001). The API gains a cursor for
paging through runs, records one real run on a fresh server so the viewer is never empty, and marks
runs a restart cut short as interrupted. The web app gets `/runs` and `/runs/[id]`. A finished trace
is replayed by clipping it to a moment in time (`traceAt`), so live, replayed and finished runs all
render through the same components.

**Tech Stack:** FastAPI, SQLAlchemy Core (API); Next.js 16, TanStack Query, SSE via `useRunStream` (web).

**Spec:** `docs/design/2026-12-15-glassbox-design.md` (§5 everything is a trace, §8 API, §9 frontend
and its quality bar, §12 reliability, §14 Phase 4: "generic trace viewer: live + replay, click a step
to inspect it").

## Global Constraints

- No fake visuals: the flow, timeline and replay draw only spans the API returned, at their recorded times.
- The viewer is generic: nothing in it may name a house-prices step. Step summaries come from generic attribute rules.
- Previews stay truncated as stored; the viewer never fetches datasets.
- `prefers-reduced-motion`: no pulsing or animated transitions; replay still works (it is user-driven).
- Works at 375 px wide with no sideways scrolling; every control is keyboard-reachable.
- Python 3.12, ruff (100), mypy strict; TypeScript strict; generated client must match the API.

## Review Focus

1. A run id that doesn't exist, or a run evicted by the stored-runs cap → a clear "not found" state, not a crash or a spinner forever.
2. A run that is still going when opened → it streams live, then becomes replayable when it ends.
3. A run the server never finished (restart mid-run) → shown as interrupted with an error, not "running" forever.
4. A diverged run (no evaluate or predict step, result `{diverged: true}`) → the header and flow say so.
5. `?step=` naming a span that isn't in the trace → ignored; replay of a zero-length trace → no NaN.

Tests for 1, 3 and 5 are in Tasks 1–2; 2 and 4 are checked in the browser (Task 4).

---

### Task 1: API — page through runs, a first run, interrupted runs

**Files:**
- Modify: `apps/api/src/glassbox_api/tracing/sql_store.py`, `routes/runs.py`, `config.py`, `main.py`
- Test: `apps/api/tests/test_runs_api.py` (or the existing runs test module), `apps/api/tests/tracing/test_sql_store.py`
- Regenerate: `packages/api-client/openapi.json`, `src/schema.d.ts` (`npm run api:schema`)

**Interfaces:**
- Produces: `GET /api/v1/runs?limit=&before=<run_id>` → `list[Run]`, newest first, only runs created before `before`; unknown `before` → 404 problem.
- Produces: `TraceStore.list_runs(limit: int, before: str | None = None)`, `TraceStore.fail_interrupted() -> int`.
- Produces: setting `seed_run: bool = True` (`GLASSBOX_SEED_RUN`).

- [ ] Tests first: `test_list_runs_before_cursor` (3 runs → `before=<newest>` returns the other two, newest first), `test_list_runs_unknown_cursor_404`, `test_fail_interrupted_marks_running_runs_and_spans` (status `error`, `ended_at` set, error text "Interrupted: the server restarted before this run finished."), `test_seed_run_on_empty_store` (one run, ends `ok`), `test_no_seed_when_runs_exist`. Watch them fail.
- [ ] Implement: cursor by `seq` (`seq < seq of before`); `fail_interrupted` updates runs and spans with status `running`; lifespan calls `fail_interrupted()` after migrating, then starts one `house-prices` run with `pace_ms: 0` when `seed_run` and the store is empty. The test fixture sets `seed_run=False`.
- [ ] Run ruff, mypy, pytest; regenerate the client; commit `feat(api): page through runs, record a first run, close interrupted runs`.

### Task 2: Web — replay and flow logic

**Files:**
- Create: `apps/web/src/lib/replay.ts`, `apps/web/src/lib/flow.ts`
- Test: `apps/web/src/lib/replay.test.ts`, `apps/web/src/lib/flow.test.ts`

**Interfaces:**
- Produces: `traceDurationMs(run: Run, spans: Span[]): number` (≥ 0; run end, else the latest span end or start).
- Produces: `traceAt(run: Run, spans: Span[], elapsedMs: number): { run: Run; spans: Span[] }` — spans started by then; a span not ended by then becomes `running` with no end, duration or output; the run is `running` until its end.
- Produces: `stepSummary(span: Span): string | null` — generic rules in order: `removed` → "−965 rows"; `rows` → "20,640 rows"; `train_rows`+`test_rows` → "15,660 train · 3,915 test"; `features` (array) → "7 features"; `epochs_completed` → "150 epochs" or "diverged at epoch 14"; `epoch`+`train_loss` → "loss 0.626"; `r2` → "R² 0.62"; else the first numeric attribute as "name value"; else null.
- Produces: `flowSteps(spans: Span[]): FlowStep[]`, `FlowStep = { span: Span; children: Span[] }` — top-level spans in start order, each with its direct children in start order.

- [ ] Tests first with the values above, plus: `traceAt` at 0 shows only spans that start at the run's start; past the end returns the trace unchanged; zero-length trace has duration 0; spans whose parent isn't in the list are treated as top level.
- [ ] Implement; vitest, tsc, eslint; commit `feat(web): replay and flow logic for any trace`.

### Task 3: Web — the flow viewer

**Files:**
- Create: `apps/web/src/components/flow/FlowGraph.tsx`, `ReplayBar.tsx`, `TraceExplorer.tsx`, `RunHeader.tsx`, `RunsTable.tsx`
- Create: `apps/web/src/app/runs/page.tsx`, `apps/web/src/app/runs/[id]/page.tsx`, `apps/web/src/hooks/useTrace.ts`
- Modify: `components/trace/TraceViewer.tsx` (selection becomes props), `components/trace/SpanDetails.tsx` (attributes as a readable list, time into the run, raw JSON on request), `components/site/Nav.tsx` (Runs), `components/run/LiveRun.tsx` and `stations/TrainView.tsx` (link to the run's page)
- Test: `apps/web/src/components/flow/FlowGraph.test.tsx` (static render, as `Scene3D.test.tsx`)

**Interfaces:**
- Consumes: Task 1's `before` cursor; Task 2's `traceAt`, `traceDurationMs`, `flowSteps`, `stepSummary`.
- Produces: `useTrace(runId)` → `{ run, spans, live, notFound, error }`: fetches `/runs/{id}/trace`; when the run is `running`, follows `/runs/{id}/events` instead.
- Produces: `FlowGraph({ spans, selectedId, onSelect })`, `TraceViewer({ run, spans, selectedId, onSelect })`.

- [ ] FlowGraph test first: every top-level step's name and summary render; a running step is marked running; children render as buttons; the selected step has `aria-pressed="true"`.
- [ ] Build: `/runs` lists recent runs (status, learning rate and epochs, result, duration, when) with "Load older runs" via `before`, refreshing every 5 s while a run is going. `/runs/[id]`: header, Flow/Timeline toggle, replay bar for finished runs (play/pause, 1×/4×/10×, scrubber), live badge while running, step details, the run's loss chart from `/runs/{id}/metrics`, a link to the raw JSON, `?step=` kept in the URL.
- [ ] vitest, tsc, eslint, `next build`; commit `feat(web): flow viewer for any run, live or replayed`.

### Task 4: Check, docs, finish

- [ ] Browser: `/runs` and a finished run at desktop and 375 px; replay at 1× and 10×; a live run opened mid-way; a diverged run; a bad id; `?step=` with a bad id; reduced motion.
- [ ] README: Phase 4 done, a screenshot of the flow viewer, `/runs` in "What works today". Commit `docs: README for Phase 4`.
- [ ] Full API and web checks; push; open the pull request.
