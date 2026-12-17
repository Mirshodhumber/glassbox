# ADR 0004 — The assistant is a traced tool loop on the Messages API, with hard cost guards

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

Phase 5 adds "Ask Glassbox": an assistant that answers questions about the house-prices journey while the
visitor watches every step it takes. Four things constrain it:

1. **Visible.** Every step (the lookup, each model call, each tool run) must become a span in the same trace
   format as a training run ([ADR 0001](0001-everything-is-a-trace.md)), streamed live and replayable later.
2. **Grounded.** Answers should come from Glassbox itself: its own explanations and its real trained model, not
   from the model's general memory of California house prices.
3. **Cheap and safe in public.** The demo has no login, so anyone can ask. A question costs real money, and the
   site must never run up a bill or go blank when it stops answering live.
4. **Free hosting.** The API runs on a small free instance: no GPU, little memory, sleeps when idle.

## Decision

- **A manual tool loop on the Messages API**, not a hosted agent or the SDK's tool runner. Owning the loop is
  what lets each step become a span with its own timing, input, output and token counts, and lets the answer's
  text stream to the browser over the same Server-Sent Events as the trace (`answer.delta` events). The loop
  lives in `assistant/agent.py`; the model call is behind a small `LLM` protocol so tests script it.
- **Claude Sonnet 5.5 at `low` effort** with adaptive thinking: chat needs speed more than depth, and Sonnet
  costs half of Opus 5.5 (switchable by setting). The system prompt and tools are cached; a policy decline is
  retried once on a fallback model chosen by the API (server-side fallback). At most **5 model calls** and
  1,500 output tokens per call; an answer that hits a limit ends with a short note, never silently.
- **Retrieval is BM25 over the station narration**, built at build time into `assistant/corpus.json`
  (27 passages) by `scripts/build_corpus.py`; a test fails if the corpus is stale. Embeddings were rejected for
  now: the corpus is small and written in the words visitors use, and a local embedding model would add about
  a gigabyte of dependencies to a free instance. The three best passages travel with each question.
- **Four read-only tools**: `search_docs`, `get_station_data` (a station's key numbers, without the hundreds of
  chart points), `get_run_metrics` (a recorded training run) and `explain_prediction` (the real model's price
  for a neighbourhood, broken into what each feature added; missing features default to the training
  medians). Inputs stream as they are generated, so every input is validated (Pydantic, unknown fields
  refused) before a tool runs, and a failure goes back to the model as an `is_error` result. Nothing the
  model asks for can change data.
- **Cost guards that hold across restarts.** Every answer's cost is computed from the token usage the API
  reports and added to a per-day ledger in SQL (migration 0002). Past the daily budget ($0.50 by default) the
  assistant switches to replay mode until the next UTC day. A model the price table doesn't know is priced
  high, never as free. Each visitor gets 10 questions an hour (by client address, trusting `X-Forwarded-For`
  only as many hops as configured), and at most 3 answers run at once.
- **Replay mode plays real recordings only.** `scripts/record_showcase.py` asks the real assistant the
  suggested questions once and saves their full traces in `assistant/showcase.json`. When live answers are off
  (no key) or the budget is spent, the Ask page plays those on their recorded timing. Until they are recorded,
  the page says there is nothing to replay instead of inventing an answer.
- **An answer outlives its viewer.** The answer runs as a background task: if the visitor closes the tab, it
  still finishes and is recorded, so the ledger and the runs list stay true.

## Consequences

- The Anthropic key is read from the server's environment only; the browser never sees it, and without it
  the assistant reports `off` and the rest of the site is unaffected.
- The per-visitor limit lives in memory, so it is per API instance. Several instances would share it through
  Redis, which the roadmap adds with the playground.
- BM25 misses synonyms the narration never uses. The model can still call `search_docs` with other words, and
  that search shows up in the trace, which is the point.
- Answer costs in the trace are computed from published prices, not read from an invoice; they are close but
  not exact.
- Replays need a real key once. Until `showcase.json` is recorded, a deployment without a key shows the Ask
  page with an explanation of the steps and nothing to play.
