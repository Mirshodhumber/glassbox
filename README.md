# Glassbox

**Watch machine learning happen — step by step.**

Glassbox is the opposite of a black box. Every model, every prediction and every AI answer can be
opened up and watched as it runs: the data going in, the training loop, the evaluation, and — when you
ask the built-in assistant a question — every retrieval, model call and tool call behind its answer.

> 🚧 **Status: under active development.** Phase 1 (foundation) is in progress.
> Read the full [system design](docs/design/2026-12-15-glassbox-design.md).

## The idea: everything is a trace

Training a model, making a prediction, answering a question — all of them produce the same thing: a
**run** made of nested **spans** (steps), each with timing, inputs, outputs and metrics. The backend
records spans as work happens and streams them to the browser; one viewer draws any trace, live or
replayed. The visuals are never faked — they *are* the real run.

```text
Run "Answer: why is this house $412k?"
├── retrieve_docs          retrieval    38 ms   3 chunks found
├── llm_call #1            llm         910 ms   decides to call a tool
├── explain_prediction     tool        120 ms   top features: size, location
│   └── model.predict      predict       4 ms
└── llm_call #2            llm        1430 ms   final answer streamed
```

## Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js (App Router), TypeScript, Tailwind CSS, React Three Fiber |
| Backend | Python, FastAPI, Pydantic v2, scikit-learn / PyTorch |
| AI | Claude API (streaming + tool use) |
| Data | Postgres + pgvector, Redis |
| Quality | pytest, Vitest, Playwright, ruff, mypy, GitHub Actions |

## Roadmap

- [ ] **Phase 1 — Foundation:** monorepo, API with live traces, typed client, web shell, CI
- [ ] **Phase 2–3 — Journey 1:** predict house prices, six interactive 3D stations
- [ ] **Phase 4 — Flow viewer:** inspect any trace, live or replayed
- [ ] **Phase 5 — Ask Glassbox:** AI assistant with its reasoning visible
- [ ] **Phase 6 — Journeys 2 & 3:** handwritten digits (CNN), review sentiment (embeddings)
- [ ] **Phase 7 — Playground:** train on your own CSV
- [ ] **Phase 8 — Connected projects:** other apps stream their pipelines in
- [ ] **Phase 9 — Polish & launch**

## License

[MIT](LICENSE)
