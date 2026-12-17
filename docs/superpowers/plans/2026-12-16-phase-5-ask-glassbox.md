# Phase 5 — Ask Glassbox Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An AI assistant that answers questions about the house-prices journey while every step it takes
(looking up the docs, each model call, each tool call) streams into the flow viewer as a live trace.

**Architecture:** `POST /api/v1/chat` runs one answer as a `chat` run through the existing `Tracer`, and
streams its trace events plus `answer.delta` text events back as Server-Sent Events on the same response.
The agent loop is ours (manual tool loop on the Anthropic beta Messages API, streamed), behind a small
`LLM` protocol so tests drive it with a scripted fake. Retrieval is BM25 over the station narration,
indexed at build time into a JSON corpus inside the API package. A SQL ledger records daily spend; past the
cap, or with no API key, the assistant switches to replay mode (recorded real answers, zero cost).

**Tech Stack:** FastAPI, `anthropic` Python SDK 2.x (beta Messages stream, server-side fallback), SQLAlchemy
Core + Alembic, Next.js 16 / React 19 / TanStack Query, Vitest.

**Spec:** `docs/design/2026-12-15-glassbox-design.md` §5 (everything is a trace), §8 (`POST /chat` streams
answer tokens and trace spans in one stream), §9 (Ask panel: chat beside "behind the scenes"), §10 (the
assistant), §12 (security), §15.2 (Sonnet 5.5 default, Opus 5.5 as a switch), §15.6 (free retrieval).

## Global Constraints

- Default model `claude-sonnet-5-5`; `claude-opus-5-5` selectable by setting (`GLASSBOX_ASSISTANT_MODEL`).
- Tools are read-only. The API key lives only in the server environment (`ANTHROPIC_API_KEY`).
- Running cost target ≤ $20/month in total: daily assistant cap defaults to $0.50.
- Per-visitor limit defaults to 10 questions per hour; max answer length is bounded (`max_tokens`).
- Sonnet 5.5 rules: no forced `tool_choice`; `thinking: {"type": "disabled"}` is a 400 (use adaptive at
  `effort: "low"`); pass assistant content back unchanged; branch on `stop_reason` (incl. `refusal`);
  server-side fallback `fallbacks: "default"` with beta `server-side-fallback-2026-07-01`; streaming client
  tools set `eager_input_streaming: true` and their inputs are validated before running.
- Never fake visuals: replay mode plays back traces recorded from real answers only.
- Errors are RFC 9457 problem details; every public endpoint documented in OpenAPI; the TypeScript client is
  regenerated and CI's contract check passes.

## Review Focus

- No API key on the server: `GET /assistant` reports `off`, `POST /chat` returns a 503 problem, and the Ask
  page offers replays instead of an error.
- Daily cap reached: the next question gets a 503 problem and the page switches to replay; spend survives a
  restart because it is in SQL.
- The model calls an unknown tool or sends input that fails validation: the tool span is an error, the
  model gets an `is_error` tool result, and the answer still finishes; a loop that never stops is cut off
  after a fixed number of model calls.
- A refusal (`stop_reason: "refusal"`) ends the answer with a short, polite message and is recorded.
- The visitor closes the page mid-answer: the answer still finishes and is recorded, so `/runs/{id}` shows
  the complete trace.

---

### Task 1: Retrieval over Glassbox's own explanations

**Files:**
- Create: `apps/api/scripts/build_corpus.py`, `apps/api/src/glassbox_api/assistant/__init__.py`,
  `apps/api/src/glassbox_api/assistant/corpus.json`, `apps/api/src/glassbox_api/assistant/retrieval.py`
- Test: `apps/api/tests/assistant/test_retrieval.py`

**Interfaces:**
- Produces: `Chunk(id: str, station: str, title: str, text: str)`; `build_chunks(content_dir: Path) ->
  list[Chunk]`; `load_corpus() -> list[Chunk]` (cached); `Hit(chunk: Chunk, score: float)`;
  `Bm25Index(chunks).search(query: str, k: int = 3) -> list[Hit]`; `search(query, k=3) -> list[Hit]`.

- [ ] Tests: chunks split at `##` headings with MDX components and imports stripped; a query about
  "learning rate too big" ranks the training chunk first; an empty or stop-word-only query returns `[]`;
  `corpus.json` equals `build_chunks(content/journeys)` (fails when narration changes without a rebuild).
- [ ] Run, watch them fail; implement; run, watch them pass; commit `feat(api): retrieval over the narration`.

### Task 2: The assistant core

**Files:**
- Create: `assistant/pricing.py`, `assistant/usage.py`, `assistant/tools.py`, `assistant/llm.py`,
  `assistant/agent.py`, `migrations/versions/0002_assistant_usage.py`; Modify: `db.py`, `config.py`
- Test: `tests/assistant/test_pricing.py`, `test_usage.py`, `test_tools.py`, `test_agent.py`

**Interfaces:**
- Produces: `cost_usd(model: str, usage: Usage) -> float`; `Usage(input_tokens, output_tokens,
  cache_read_tokens, cache_write_tokens)`; `UsageLedger(engine).spent_today() -> float` /
  `.record(cost_usd, usage)`; `RateLimiter(limit, window_s).allow(key, now) -> bool`;
  `TOOLS: dict[str, Tool]` with `Tool.spec` (Anthropic tool param) and `async Tool.run(input, run) -> JsonValue`;
  `ModelReply(content, text, tool_calls, stop_reason, model, usage)`; `LLM.reply(system, tools, messages,
  on_text) -> ModelReply`; `AnthropicLLM(settings)`; `answer(question, history, run, llm, on_text) ->
  dict[str, JsonValue]` (the run result).

- [ ] Tests: cost per model incl. cache reads/writes and unknown models (priced as Opus, never free);
  ledger sums today's spend and ignores yesterday; limiter allows `limit` per window then refuses;
  `explain_prediction` fills missing features with training medians and its parts sum to the price;
  unknown station → tool error; agent with a scripted fake: text-only answer; tool call then answer (spans
  `retrieve_docs`, `llm_call 1`, `tool: …`, `llm_call 2` in order); invalid tool input → `is_error`
  result and a finished answer; unknown tool name; refusal; the model-call cap; usage and cost summed.
- [ ] Run, fail, implement, pass; commit `feat(api): assistant core — tools, agent loop, cost guards`.

### Task 3: The chat API

**Files:**
- Create: `routes/chat.py`, `assistant/service.py`, `assistant/showcase.py`, `assistant/showcase.json`,
  `scripts/record_showcase.py`; Modify: `main.py`, `tracing/models.py` (`answer.delta` event, `text`)
- Test: `tests/test_chat_api.py`; regenerate `packages/api-client`

**Interfaces:**
- Produces: `GET /api/v1/assistant` → `AssistantStatus(mode: "live"|"replay"|"off", model, questions_per_hour,
  suggestions: list[str], showcase: list[ShowcaseItem])`; `POST /api/v1/chat` (`ChatRequest(question ≤ 500
  chars, history ≤ 6 turns)`) → `text/event-stream` of `TraceEvent`; 429 / 503 problem details;
  `GET /api/v1/assistant/showcase/{slug}` → `Trace`.

- [ ] Tests: stream carries `run.started`, span events, `answer.delta`, `run.ended` with the answer; 503 when
  off and when over budget; 429 past the per-visitor limit; 422 for an empty or too-long question; the
  answer finishes when the client disconnects; showcase 404 for an unknown slug.
- [ ] Run, fail, implement, pass; regenerate the client; commit `feat(api): POST /chat streams the answer and its trace`.

### Task 4: The Ask page

**Files:**
- Create: `apps/web/src/lib/sse.ts`, `hooks/useAsk.ts`, `components/ask/*`, `app/ask/page.tsx`;
  Modify: `lib/flow.ts` (summaries for retrieval/llm/tool steps), `components/site/Nav.tsx`, station layout
- Test: `lib/sse.test.ts`, `lib/flow.test.ts`, `components/ask/*.test.tsx`

- [ ] Tests: SSE parser handles split chunks, multi-line data, comments; step summaries for
  `chunks`, tokens and `price`; message list renders user and assistant turns; mode banner per mode.
- [ ] Build: chat on the left (suggested questions, streaming answer, input with a 500-character limit),
  "behind the scenes" on the right (the live `TraceExplorer`), "Open in the flow viewer" when done; replay
  mode plays a showcase trace on its recorded timing; Nav gains "Ask"; stations get "Ask about this step".
- [ ] vitest, tsc, eslint, `next build`; commit `feat(web): Ask Glassbox — chat beside its live trace`.

### Task 5: Check, document, ship

- [ ] Browser: `/ask` off mode (no key here) at desktop and 375 px; a scripted live answer through the real
  endpoint (fake LLM via a test-only setting is NOT shipped — use the API test suite for the live path);
  replay of a showcase trace if one exists.
- [ ] README (Phase 5, what works, how to add a key), ADR 0004 (assistant design), full checks, self-review,
  push, open PR #5. Do not merge without the user's go-ahead.
