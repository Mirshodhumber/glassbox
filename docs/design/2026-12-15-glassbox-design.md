# Glassbox — System Design (v1)

> Working name **Glassbox**: the opposite of a "black box". Every model, every prediction and every
> AI answer can be opened up and watched step by step. 

Status: **Approved — build started 2026-12-15.**
Date: 2026-12-15 · Approach: **A — Next.js (TypeScript) frontend + Python (FastAPI) backend, one repo**

---

## 1. Why this exists

Glassbox is a flagship portfolio project for a **Full-stack AI Engineer**. It proves, in one live link,
the ability to build:

- a polished, interactive **3D frontend**,
- a clean, typed, documented **API and backend**,
- **real machine learning** (real data, real training, real metrics),
- a **production AI agent** whose every step is visible,
- and ship it with **tests, CI, deployment, monitoring and docs**.

Two people must be won over:

| Visitor | Time they give | What they must leave with |
|---|---|---|
| Recruiter (non-technical) | ~60 seconds | "This is impressive and I understand what it does." |
| Hiring engineer / interviewer | 10–30 minutes, reads code | "This person builds like a professional." |

A third audience, **learners**, is the story the product tells: "understand machine learning by seeing it".

## 2. Goals, non-goals, anti-goals

**Goals (v1)**

1. **Journeys** — 3 guided walkthroughs of a full ML pipeline, ~6 clickable stations each, each with a
   3D scene, plain-language narration and a "go deeper" panel (math + real code).
2. **Ask Glassbox** — an AI assistant. While it answers, a **live flow view** shows exactly what happens
   behind the scenes: retrieval, model calls, tool calls, timing, data passed.
3. **Playground** — upload a small CSV; Glassbox trains a model on it and walks you through the same stations.
4. **Connected projects** — other projects (e.g. DobraDoroga) plug in and show their own pipelines and
   traces in the same viewer, via a tiny SDK.
5. **Production quality** — typed end to end, tested, CI on every PR, deployed, monitored, documented.

**Non-goals (v1)**

- Not a general ML platform or AutoML product.
- No user accounts / login (anonymous sessions only). Can be added later.
- No training of large models; datasets are small and curated.
- Mobile gets a simplified 2D version, not the full 3D experience.

**Anti-goals (would be a failure even if it "works")**

- Animations that are **fake** — every visual must be driven by real data from a real run.
- Many half-finished features. One complete journey beats three broken ones.
- A leaked API key or an **unbounded AI bill**.
- A slow first load (> 3 s) — recruiters leave.
- Code an interviewer would be embarrassed to read.

## 3. Constraints

- Solo developer, building **one slice per day**; every day ends with something merged, tested and deployed.
- Low running cost: free tiers where possible; AI spend capped (target **≤ $20/month** total).
- Desktop browsers first (Chrome, Edge, Firefox, Safari); graceful 2D fallback on mobile / low-end GPUs.

## 4. Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| **A** | Next.js + TypeScript frontend, Python FastAPI backend, one repo | Two languages, two deploys; but it is exactly the stack AI teams hire for, and Python owns the ML ecosystem | **Chosen** |
| B | Everything in TypeScript (Next.js API routes, ML in the browser) | Simplest to host; but thin backend story and weak ML credibility for an AI role | Rejected |
| C | Microservices (gateway, ML service, agent service, queue, Kubernetes) | Impressive on paper; too much infrastructure for one person, high risk of never finishing | Rejected — A is designed so it *could* be split later |

## 5. The one idea that holds it all together: **everything is a trace**

Training a model, making a prediction, answering a question, a connected project running its pipeline —
all of them produce the **same thing**: a *Run* made of nested *Spans* (steps), each with start/end time,
type, inputs, outputs and metrics.

- The **backend** records spans as work happens and streams them to the browser.
- The **frontend** has *one* viewer that can draw any trace — live or replayed.
- **Connected projects** only need to send spans in the same format.

This keeps the system small, makes the visuals honest (they *are* the real run), and is a strong
interview talking point (it is how real observability tools such as OpenTelemetry work).

```text
Run "Answer: why is this house $412k?"
├── span  retrieve_docs        (retrieval)  38 ms   3 chunks found
├── span  llm_call #1          (llm)       910 ms   decides to call a tool
├── span  tool: explain_prediction (tool)  120 ms   top features: size, location
│   └── span  model.predict    (predict)    4 ms
└── span  llm_call #2          (llm)      1430 ms   final answer streamed
```

## 6. Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser — Next.js (TypeScript)"]
    UI[Pages & UI<br/>Tailwind + shadcn/ui]
    R3F[3D stations<br/>React Three Fiber]
    FLOW[Flow viewer<br/>live trace graph]
    CLIENT[Typed API client<br/>generated from OpenAPI]
  end

  subgraph API["Backend — FastAPI (Python)"]
    REST[REST + SSE endpoints]
    JOUR[Journey service]
    ML[ML service<br/>scikit-learn / PyTorch]
    AGENT[Agent orchestrator<br/>Claude API + tools]
    TRACE[Trace service<br/>spans & events]
  end

  WORKER[Background worker<br/>training jobs]
  PG[(Postgres + pgvector<br/>journeys, runs, spans,<br/>docs, embeddings)]
  REDIS[(Redis<br/>job queue, pub/sub,<br/>rate limits)]
  S3[(Object storage<br/>datasets, model files)]
  CLAUDE[[Claude API]]
  EXT[Connected projects<br/>e.g. DobraDoroga<br/>via glassbox-trace SDK]

  UI --> CLIENT --> REST
  R3F --> CLIENT
  FLOW <-- SSE stream --- REST
  REST --> JOUR & ML & AGENT & TRACE
  ML --> WORKER
  WORKER --> REDIS
  AGENT --> CLAUDE
  AGENT --> ML
  TRACE --> REDIS
  JOUR & TRACE & AGENT --> PG
  ML & WORKER --> S3
  EXT -- POST spans --> REST
```

**How a live update reaches the screen:** a worker or the agent writes a span → it is saved in Postgres
and published on Redis → the API's SSE endpoint forwards it to every browser watching that run → the
flow viewer and 3D scene update. Postgres is the record; Redis is the fast pipe.

### Technology choices

| Layer | Choice | Why |
|---|---|---|
| Frontend framework | **Next.js (App Router) + TypeScript (strict)** | Industry standard; fast first load with server rendering |
| 3D | **React Three Fiber + drei** (Three.js) | 3D as React components; huge ecosystem |
| UI | **Tailwind CSS + shadcn/ui**, Framer Motion | Professional look fast, accessible components |
| Charts / math | Visx or Recharts; **KaTeX** for formulas | |
| Data fetching / state | **TanStack Query** (server data) + **Zustand** (UI state) | |
| API client | **Generated from the backend's OpenAPI** | Types shared end to end — change the API, the frontend fails to compile |
| Backend | **FastAPI + Pydantic v2**, Python 3.12, `uv` for packages | Typed, fast, auto-documented API |
| ORM / migrations | SQLAlchemy 2 + Alembic | |
| ML | scikit-learn, PyTorch (small CNN), pandas; SHAP for explanations | |
| Embeddings (for retrieval) | sentence-transformers small model, stored in **pgvector** | No extra paid service |
| Agent | **Claude API** (official Anthropic Python SDK), streaming + tool use | |
| Jobs | **arq** (Redis-based async worker) | Training must not block web requests |
| Database / cache | Postgres 16 + pgvector; Redis | |
| Storage | S3-compatible (Cloudflare R2) | Datasets and trained model files |
| Testing | pytest, Vitest, **Playwright** (end-to-end) | |
| Quality | ruff, mypy, ESLint, Prettier, pre-commit | |
| Observability | Structured logs, OpenTelemetry, Sentry (free tier) | |
| CI/CD | GitHub Actions; preview deploy per PR | |
| Hosting | Frontend: **Vercel**. API + worker: **Docker on Render or Fly.io**. DB: **Neon** (Postgres + pgvector). Redis: **Upstash**. | Mostly free tiers |

## 7. Data model

```mermaid
erDiagram
  JOURNEY ||--o{ STATION : has
  JOURNEY }o--|| DATASET : uses
  JOURNEY ||--o{ MODEL_ARTIFACT : produces
  RUN ||--o{ SPAN : contains
  SPAN ||--o{ SPAN : "parent of"
  RUN ||--o{ METRIC : records
  CONVERSATION ||--o{ MESSAGE : has
  MESSAGE ||--o| RUN : "traced by"
  DOC_CHUNK }o--|| JOURNEY : "explains"
  PROJECT ||--o{ RUN : sends
```

| Entity | Key fields |
|---|---|
| **Journey** | slug, title, summary, dataset_id, order, status |
| **Station** | journey_id, slug, order, title, narration (MDX), scene_type, data_endpoint |
| **Dataset** | name, source & license, rows, columns, storage_key, profile (JSON stats) |
| **ModelArtifact** | journey_id / run_id, algorithm, params, metrics, storage_key, version |
| **Run** | id, kind (`train` \| `predict` \| `chat` \| `external`), status, params, started_at, finished_at, project_id? |
| **Span** | id, run_id, parent_id, name, type (`data`,`train`,`eval`,`predict`,`retrieval`,`llm`,`tool`), start, end, attributes (JSON), input_preview, output_preview, tokens?, cost? |
| **Metric** | run_id, step, name, value (e.g. loss per epoch) |
| **Conversation / Message** | session_id, role, content, run_id (its trace) |
| **DocChunk** | source (station/journey), text, embedding (vector) |
| **Project** | name, repo_url, manifest (JSON), api_key_hash, owner |

Previews are **truncated** (never whole datasets) so traces stay small and safe to show publicly.

## 8. API (v1)

All under `/api/v1`. JSON in/out, documented automatically at `/docs` (OpenAPI).
Streaming endpoints use **Server-Sent Events (SSE)**.

| Method & path | Purpose |
|---|---|
| `GET /journeys` | List journeys |
| `GET /journeys/{slug}` | Journey with its stations |
| `GET /journeys/{slug}/stations/{station}` | Data for that station's visual (sample rows, feature stats, decision surface grid, embedding points, …) |
| `POST /runs` | Start a training run with chosen parameters → `run_id` |
| `GET /runs/{id}` | Run status, metrics, summary |
| `GET /runs/{id}/events` | **SSE** — live spans and metrics |
| `GET /runs/{id}/trace` | Full trace (for replay) |
| `POST /predict/{model}` | Prediction + explanation (feature contributions) |
| `POST /chat` | **SSE** — answer tokens *and* trace spans in one stream |
| `POST /playground/datasets` | Upload CSV (≤ 5 MB, ≤ 10k rows) → dataset profile |
| `POST /playground/runs` | Train on an uploaded dataset |
| `GET /projects`, `GET /projects/{id}` | Connected projects and their pipeline manifests |
| `POST /projects/{id}/spans` | Ingest spans from a connected project (API key required) |
| `GET /health`, `GET /ready` | Health checks for hosting |

Errors use one consistent format (RFC 9457 "problem details"). Every response carries a request ID that
also appears in logs.

## 9. Frontend — what the visitor sees

```text
┌──────────────────────────────────────────────────────────────┐
│  GLASSBOX         Journeys   Playground   Projects   How it works   [Ask ✦] │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│        [ slowly rotating 3D scene: data → model → answer ]   │
│                                                              │
│   "Watch machine learning happen — step by step."            │
│   [ Start: Predict house prices ▸ ]   [ See the AI think ▸ ]  │
│                                                              │
└──────────────────────────────────────────────────────────────┘

Journey station view
┌────────── stations: ①Data ②Clean ③Features ④Train ⑤Evaluate ⑥Predict ─┐
│                                        │  ④ Training                  │
│     [ 3D scene: points + fitting       │  Plain-language narration…   │
│       surface, updates every epoch ]   │  [ loss chart, live ]        │
│                                        │  ▸ Go deeper (math + code)   │
│   ◂ Back              Next station ▸   │  [ Ask about this step ✦ ]   │
└────────────────────────────────────────┴──────────────────────────────┘

Ask panel (slides in from the right on any page)
┌───────────── chat ──────────────┬──────── behind the scenes ───────────┐
│ You: why is this house $412k?   │  ● retrieve_docs   38ms  ✓           │
│ Glassbox: Mostly its size…      │  ● llm_call        910ms ✓           │
│ (streaming)                     │  ● explain_prediction 120ms ◌ running │
│                                 │  click any step → inputs / outputs    │
└─────────────────────────────────┴───────────────────────────────────────┘
```

**Pages:** `/` landing · `/journeys/[slug]/[station]` · `/playground` · `/projects` and
`/projects/[id]` · `/how-it-works` (Glassbox explains *its own* architecture using its own flow viewer).

**Journeys in v1** (each covers a different kind of ML):

| # | Journey | Data | Model | Signature 3D visual |
|---|---|---|---|---|
| 1 | Predict house prices | Tabular (open housing dataset) | Linear regression → gradient boosting | Points in 3D with a fitting surface that bends as it trains |
| 2 | Read handwritten digits | Images (MNIST) | Small CNN (PyTorch) | A digit flowing through layers; feature maps light up |
| 3 | Is this review positive? | Text (movie reviews) | Embeddings + classifier | Reviews as points in 3D "meaning space", clusters forming |
| 3 (as built) | How does a language model write? | Text (children's stories) | A tiny transformer and its tokenizer, in NumPy | Every calculation behind each next token, part by part ([design](2026-12-18-token-engine-design.md)) |

**Quality bar for the frontend**

- Landing page: Lighthouse performance ≥ 90; 3D code loaded only when needed.
- `prefers-reduced-motion` respected; full keyboard navigation; 2D fallback when WebGL is weak or missing.
- Every 3D scene has a text equivalent (accessibility and SEO).

## 10. The assistant ("Ask Glassbox")

- **Model:** Claude via the official Anthropic SDK, streamed. Default **`claude-sonnet-5-5`** (fast, $2/$10
  per million tokens) for the public demo; easy switch to `claude-opus-5-5`. *(My call — see §15.)*
- **Tools it can use** (all **read-only**):
  `search_docs` (retrieval over Glassbox's own explanations) · `get_station_data` · `get_run_metrics` ·
  `predict` · `explain_prediction`.
- Every model call and tool call becomes a **span**, streamed to the flow view as it happens.
- **Cost and abuse protection:** per-visitor rate limit (e.g. 10 questions/hour), a daily spend cap that
  switches the assistant to **replay mode** when reached, max answer length, API key only on the server.
- **Replay mode:** a set of pre-recorded "showcase" questions plays back real traces at zero cost — so
  the demo always works for a recruiter, even if the budget is used up.

## 11. Connected projects ("collab")

1. A project describes its pipeline in a small **manifest** (`glassbox.json`: name, steps, descriptions, links).
2. It installs **`glassbox-trace`**, a tiny Python package from this repo, and marks its steps:

   ```python
   from glassbox_trace import step

   @step("detect_potholes", type="predict")
   def detect(image): ...
   ```

3. Spans are sent to `POST /api/v1/projects/{id}/spans`; the project appears under **Projects** with its
   own live/replayable flow.

First integration: a road-condition ML project, subject to its owners' agreement.

## 12. Security & reliability

- Secrets only in environment variables / host secret stores; never in the repo (checked by a secret scanner in CI).
- CORS locked to the frontend's domain; upload validation (type, size, rows); request size limits.
- Rate limiting on chat, uploads and training (Redis).
- Training runs have time and memory limits; one active playground run per visitor.
- Connected-project keys stored hashed; ingest endpoint rate-limited.
- Health checks, structured logs with request IDs, error tracking (Sentry), uptime check.
- *(Built differently: see [ADR 0006](../adr/0006-lessons-ship-with-the-site.md) and [deploy.md](../deploy.md).)*
  Free backend hosting can "fall asleep" when idle. The landing page and journey content are served
  from Vercel (always fast); the API is kept warm by the uptime check, and journeys use pre-trained
  models plus short live "watch it train" runs, so nothing a recruiter clicks waits on a long job.

## 13. Repository layout

```text
glassbox/
├── apps/
│   ├── web/                 Next.js frontend
│   └── api/                 FastAPI backend + worker
├── packages/
│   ├── api-client/          TypeScript client generated from OpenAPI
│   └── trace-sdk/           glassbox-trace Python package
├── ml/                      training scripts & notebooks per journey (reproducible)
├── content/                 narration & deep-dive text (MDX)
├── infra/                   docker-compose, deploy configs
├── docs/                    architecture, decisions (ADRs), this design
└── .github/workflows/       CI/CD
```

Professional habits from day 1: one branch + pull request per day, conventional commit messages,
CI must pass to merge, a README with a demo GIF, live link and "run it locally in one command".

## 14. Roadmap — one slice per day

Every day ends with: a merged PR, CI green, preview deployed, and a short note of what changed.

| Phase | Days | Outcome |
|---|---|---|
| **1. Foundation** | 3–7 | Monorepo, docker-compose (Postgres, Redis), FastAPI skeleton with health + OpenAPI, Next.js skeleton + design system, generated API client, CI, first deploy of both apps |
| **2. Journey 1 — data & training** | 8–11 | House-price dataset + training pipeline, Run/Span/Metric storage, live SSE events, station data endpoints |
| **3. Journey 1 — the experience** | 12–17 | 6 stations: layout, narration, then 3D scenes one by one, live training view, deep-dive panels |
| **4. Flow viewer** | 18–20 | Generic trace viewer: live + replay, click a step to inspect it |
| **5. Ask Glassbox** | 21–26 | Docs indexing + retrieval, tools, streaming chat with live trace, guardrails, replay mode |
| **6. Journeys 2 & 3** | 27–34 | Digits (CNN) and the token engine (a tiny transformer, replacing the planned reviews journey) |
| **7. Playground** | 35–38 | CSV upload, profiling, training, walkthrough on your own data |
| **8. Connected projects** | 39–42 | Manifest, `glassbox-trace` SDK, ingest endpoint, first integration |
| **9. Polish & launch** | 43–47 | Performance, accessibility, end-to-end tests, `/how-it-works`, README + demo video, portfolio site, launch post |

About **9–10 weeks** of daily sessions. A detailed task list (files, tests, acceptance checks) is written
per phase just before it starts, so it reflects what we learned in the phase before.

**Definition of done for v1:** live URL; all 3 journeys complete; assistant with live trace and replay
mode; playground; one connected project; e2e tests green in CI; Lighthouse ≥ 90 on landing; README with
demo; running cost ≤ $20/month.

## 15. Decisions made at approval

1. Name **Glassbox**.
2. Assistant defaults to **Claude Sonnet 5.5** for cost; Opus 5.5 available as a switch.
3. The three journeys: house prices, handwritten digits, review sentiment. (Changed 2026-12-18: the
   third journey is the token engine instead, at the owner's request.)
4. Hosting: Vercel + Render/Fly.io + Neon + Upstash + R2 (mostly free tiers).
5. No login in v1.
6. Retrieval uses a free open-source embedding model instead of a paid embedding service.
