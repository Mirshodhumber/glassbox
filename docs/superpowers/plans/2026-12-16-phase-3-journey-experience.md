# Phase 3 — Journey 1: the experience — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each of Journey 1's six stations becomes a guided experience: a 3D scene driven by real
data, plain-language narration, and a "Go deeper" panel with the math and the real code.

**Architecture:** The API gains the few extra arrays the scenes need (which rule removed a row,
sampled feature rows, the model at every epoch, test predictions). Narration lives in MDX files under
`content/`, compiled at build time (KaTeX for math, Shiki for code) so it ships as static HTML with no
client JavaScript. 3D scenes are React Three Fiber components, loaded only on station pages and only
on screens that can show them; everywhere else the existing 2D charts stand in.

**Tech Stack:** FastAPI, numpy (API); Next.js 16 + `@next/mdx`, remark-math, rehype-katex,
rehype-pretty-code (Shiki), three, @react-three/fiber 9, @react-three/drei 10 (web).

**Spec:** `docs/design/2026-12-15-glassbox-design.md` (§2 goals and anti-goals, §9 frontend and its
quality bar, §13 layout, §14 Phase 3).

## Global Constraints

- No fake visuals: every scene is computed from API data from the real reference model or a real live run. Tweening between two real states is allowed; inventing states is not.
- Samples stay ≤ 1,500 points per payload; previews stay truncated.
- 3D code is loaded only on station pages (dynamic import, `ssr: false`), never on the landing page.
- `prefers-reduced-motion`: no auto-rotation and no animated transitions.
- No WebGL, or a viewport narrower than 768 px → no canvas is created and three.js is not downloaded; the 2D charts show instead.
- Every scene has a text equivalent (screen-reader description generated from the same data).
- Narration and deep dives are static HTML at build time (readable with the API down, and by search engines).
- Every code snippet in a deep dive is a verbatim excerpt of the file it names; a test enforces it.
- Python 3.12, ruff (100), mypy strict; TypeScript strict; generated client must match the API.

## Review Focus

1. No WebGL (blocked GPU, old laptop) → the station shows 2D charts and narration, no crash, no blank box.
2. Phone width (< 768 px) → three.js is never fetched; narration and 2D charts render.
3. A learning rate that makes training diverge (≥ 0.5) → the run stops with `diverged: true` instead of producing `inf`/`NaN` (which cannot be sent as JSON), and the scene says so.
4. API asleep or down → narration still renders; the scene area shows a skeleton or an error, not an empty page.
5. `prefers-reduced-motion` → scenes are still; scrubbing epochs still updates the plane instantly.

---

### Task 1: API — data for the scenes, and divergence

**Files:**
- Modify: `apps/api/src/glassbox_api/journeys/house_prices/dataset.py` (`CleanResult` records which raw rows each rule removed)
- Modify: `apps/api/src/glassbox_api/journeys/models.py`, `.../house_prices/stations.py`, `.../house_prices/pipeline.py`, `.../house_prices/model.py`
- Test: `apps/api/tests/journeys/test_dataset.py`, `test_journeys_api.py`, `test_pipeline.py`, `test_model.py`
- Regenerate: `packages/api-client/openapi.json`, `packages/api-client/src/schema.d.ts`

**Interfaces (produces):**
- `CleanResult.removed: dict[str, NDArray[np.intp]]` — raw row indices dropped by each rule, in rule order.
- `CleanStation.points: list[CleanPoint]`; `CleanPoint(longitude, latitude, value, removed_by: str | None)`: every rule's removed rows (up to 200 per rule) plus a random sample of kept rows, 1,500 total.
- `FeaturesStation.rows: list[dict[str, float]]` — ≤ 800 sampled rows, keys = `FEATURES` + `median_house_value`.
- `TrainStation.history: list[EpochModel]`, `EpochModel(epoch, baseline, coefficients: dict[str, float])` — the model after every epoch, in dollars: `price = baseline + Σ coefficients[f] · (x_f − feature_means[f])`.
- `TrainStation.feature_means: dict[str, float]`, `TrainStation.rows: list[dict[str, float]]` (≤ 800 training rows, same keys as above).
- `EvaluateStation.rows: list[dict[str, float]]` — ≤ 800 test rows: `FEATURES` + `median_house_value` (actual) + `predicted`.
- `GradientDescent.model()` already gives `baseline` and `coefficients()`; live checkpoint spans add attributes `baseline: float` and `coefficients: dict[str, float]`.
- `DIVERGENCE_LOSS = 1e3` in `model.py`; `EpochStats.diverged` property (`not finite or > DIVERGENCE_LOSS`). Pipeline: on divergence, record `diverged=True` on the train span, skip evaluate/predict, return `{"diverged": True, "epochs_completed": n}`.

- [ ] Tests first: `test_clean_records_removed_rows_per_rule` (removed counts equal each step's `rows_before - rows_after`; removed and kept indices are disjoint and cover all rows); `test_clean_station_points_include_each_rule` (≤ 1,500 points, every rule present, kept points have `removed_by` null); `test_features_and_train_rows_are_capped_with_all_columns`; `test_train_history_reproduces_final_predictions` (plane formula at the last epoch equals `predict` for a sample row within $1); `test_evaluate_rows_predicted_matches_model`; `test_diverging_run_stops_and_says_so` (lr 1.0, 1,000 epochs → result `diverged: true`, no `evaluate` span, run status succeeded); `test_checkpoint_spans_carry_the_dollar_model`.
- [ ] Run them: FAIL (missing fields/attributes).
- [ ] Implement; keep `station_data` cached; samples use fixed seeds.
- [ ] `uv run pytest`, `ruff check`, `ruff format --check`, `mypy src` all clean; regenerate the client (`scripts/export_openapi.py`, `npm run generate` in `packages/api-client`).
- [ ] Commit `feat(api): scene data for every station, stop diverging runs`.

### Task 2: Narration and deep dives (MDX)

**Files:**
- Modify: `apps/web/next.config.ts` (`createMDX` with string plugins: `remark-math`; `rehype-katex`; `["rehype-pretty-code", { theme: "github-dark-dimmed", keepBackground: false }]`), `apps/web/package.json`
- Create: `apps/web/src/mdx-components.tsx` (prose styles; `figcaption[data-rehype-pretty-code-title]` becomes a link to the file on GitHub)
- Create: `content/journeys/house-prices/{data,clean,features,train,evaluate,predict}.mdx`
- Create: `apps/web/src/content/narration.ts` (`loadNarration(slug, station)` → the MDX component, via a static import map)
- Create: `apps/web/src/components/journey/GoDeeper.tsx`, `LookFor.tsx` (server-safe, no hooks)
- Test: `apps/web/src/content/content.test.ts`

**Interfaces (produces):** `loadNarration(slug: string, station: string): Promise<ComponentType>`; MDX components `<LookFor>` (what to watch in the scene) and `<GoDeeper>` (a `<details>` with math and code).

- [ ] Test first, `content.test.ts`: every station in `JOURNEYS` has an MDX file; each file has exactly one `<GoDeeper>` containing at least one `$$` math block and one code fence; every code fence with `title="<path>"` is a verbatim substring of `<repo>/<path>` (line endings normalised). Run: FAIL (no files).
- [ ] Write the six MDX files: plain words first (no jargon without a gloss), then `<LookFor>`, then `<GoDeeper>` with formulas and excerpts from `dataset.py`, `model.py`, `pipeline.py`.
- [ ] Wire MDX into Next; the station route renders the narration on the server and passes it to the client page.
- [ ] `vitest`, `eslint`, `typecheck`, `next build` pass; station HTML contains the narration text.
- [ ] Commit `feat(web): narration and go-deeper panels for every station`.

### Task 3: Station layout and the 3D shell

**Files:**
- Create: `apps/web/src/components/journey/StationLayout.tsx` (scene left, narration right on ≥ lg; stacked below)
- Create: `apps/web/src/hooks/useWebGL.ts`, `useReducedMotion.ts`, `useMediaQuery.ts`
- Create: `apps/web/src/components/scene/Scene3D.tsx` (decides 3D vs fallback, lazy-loads the canvas, caption, sr-only description, Reset / Pause rotation buttons), `SceneCanvas.tsx` (R3F `Canvas`, camera, lights, `OrbitControls`)
- Create: `apps/web/src/lib/scene.ts` (pure: `axisScale(domain, size)`, `planeHeights`, colour helpers), test `scene.test.ts`
- Modify: `StationPage.tsx` and each station view to render through `StationLayout`

**Interfaces (produces):** `<Scene3D label description fallback>{children}</Scene3D>` — children are R3F nodes; `axisScale([min,max], size): (v) => number` mapping onto `[-size/2, size/2]`.

- [ ] Tests first for `scene.ts` (scales, degenerate domains, non-finite inputs clamp). FAIL, implement, PASS.
- [ ] Commit `feat(web): station layout and lazy 3D scene shell`.

### Task 4: Scenes — Data and Cleaning

- `DataScene`: one instanced column per neighbourhood at its longitude/latitude, height and colour by price.
- `CleanScene`: the same map from `CleanStation.points`; one toggle per rule; removed rows turn the rule's colour, then drop away when the rule is applied (instant under reduced motion).
- Text equivalents from data (`describeData`, `describeClean` in `scene.ts`, tested).
- [ ] Tests for the describe functions → implement → browser check → commit `feat(web): 3D map scenes for data and cleaning`.

### Task 5: Scenes — Features and Training (with live training)

- `FeaturesScene`: 3D scatter from `FeaturesStation.rows`; pick the X and Z features (default: median income, latitude); Y is price.
- `TrainScene`: training rows plus the model's plane `planeAt(model, axes, means)`; an epoch scrubber with play/pause over `history`; a loss readout synced to the scrubber. "Train it live": choose learning rate (0.01, 0.1, 0.3, 0.5) and epochs, start a real run, and the plane follows the checkpoint spans as they stream; a diverged run says why.
- Pure, tested: `planeAt`, `checkpointsFromSpans(spans)`.
- [ ] Tests → implement → browser check (scrub, play, live run incl. lr 0.5) → commit `feat(web): feature and training scenes with live training`.

### Task 6: Scenes — Evaluation and Prediction

- `EvaluateScene`: test rows at their actual price with a stick to the model's prediction, coloured by error size; toggle the final plane.
- `PredictScene`: a price tower: the baseline block, then one block per feature contribution (up for positive, down for negative), ending at the predicted price; updates as the sliders move.
- Pure, tested: `towerSegments(baseline, contributions)`, `errorSticks(rows)`.
- [ ] Tests → implement → browser check → commit `feat(web): evaluation and prediction scenes`.

### Task 7: Docs and finish

- README: Phase 3 status, new screenshot of a 3D station, stack rows (R3F, MDX/KaTeX/Shiki).
- `docs/adr/0003-narration-in-mdx.md`: why narration is MDX compiled at build time and how snippets are kept honest.
- Run everything: API (ruff, mypy, pytest), web (eslint, typecheck, vitest, build); browser check of all six stations at desktop and phone widths, with reduced motion, and with WebGL disabled.
- Commit `docs: README and ADR for Phase 3`; push; open the pull request.
