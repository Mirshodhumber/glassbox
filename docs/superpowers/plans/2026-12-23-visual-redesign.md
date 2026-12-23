# Visual Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the ten-step tour inside the tiny language model the home page, and give every other page the same look and plain words.

**Architecture:** Python still trains the model and exports it, with reference answers, as two JSON files. A TypeScript engine runs that model in the visitor's browser; Vitest compares it to the reference answers and pytest fails if the files go stale. The tour is one client component whose ten steps are pure functions of its state. Colours become named tokens (`ground`, `pane`, `edge`, `ink`, `soft`, `now`, `look`…) so no page names a raw colour.

**Tech Stack:** Next.js 16, React 19, Tailwind 4, Vitest; Python 3.12, NumPy, pytest. No new dependencies.

**Spec:** [docs/design/2026-12-22-visual-redesign.md](../../design/2026-12-22-visual-redesign.md)

## Global Constraints

- Every number and animation comes from the model or a recorded run.
- The words token, embedding, attention, temperature, loss, convolution, regression and gradient only appear after a plain word, or inside "See the real numbers" / "Go deeper".
- Yellow = being worked on or chosen. Raspberry = looking back, and errors.
- No gradients, glow, card grid, capital-letter labels, arrows on links, or near-black pages.
- Besley for headings and the machine's words, Atkinson Hyperlegible Next for the rest.
- Works at 375 px wide, by keyboard, in light and dark, and with reduced motion.
- Existing addresses keep working.

## Review Focus

1. A long own sentence (over 40 pieces): keep the last 40, never crash. (Task 2)
2. Emoji, other alphabets, HTML and blank text: shown as text, no broken values. (Tasks 1, 2)
3. The model file fails to load: say so and offer to try again. (Task 3)
4. Leaving the writing step mid-story: the writing stops. (Task 3)
5. The API is asleep: the tour never mentions it or waits for it. (Task 3)

## Tasks

### Task 1: The model in the browser

- Create `apps/api/src/glassbox_api/journeys/language_model/browser.py`: `model_file() -> bytes`, `reference_file() -> bytes`; `apps/api/scripts/export_browser_model.py`; `apps/api/tests/journeys/test_lm_browser.py` (committed files equal the builders' output).
- Create `apps/web/public/model/mini.json`, `apps/web/src/lib/mini/reference.json`.
- Create `apps/web/src/lib/mini/engine.ts`: `class Engine { constructor(file: ModelFile); text(id); encode(text); chances(x, heat?); read(ids, covered?): Reading; best(chances, n?); row(id) }`, `END`, `CONTEXT`.
- Test `engine.test.ts`: same pieces, same greedy writing, chances within 0.001, looks within 0.001, on every reference text.

### Task 2: Plain questions about a sentence

- Create `apps/web/src/lib/mini/words.ts`: `groupWords`, `shown`, `finish`, `favourites`, `chanceOf`, `looksBack`, `alike`, `leastAlike`, `multiplications`, `draw`, `sayPercent`, `readSentence`.
- Test `words.test.ts`: chances of the example sentence, multiplication counts equal Python's, a covered word gets no look, awkward text.

### Task 3: The tour as the home page

- Create `apps/web/src/components/tour/{Tour,steps,parts,Arcs,OwnSentence,OtherMachines}.tsx`, `tour.css`, `useMini.ts`; rewrite `app/page.tsx`.
- Test `tour.test.tsx`: every step renders for the example sentence, step 1 renders before the model loads, plain-words rule holds in the main path.

### Task 4: The look everywhere

- Tokens in `globals.css`, fonts and metadata in `layout.tsx`, `Nav`, `Footer`, `ServerStatus`, every component's classes, chart and 3D colours, icon.
- Test: no raw palette class or template marker remains in `src`.

### Task 5: Other machines, for engineers

- `/journeys` becomes "Other machines"; new `/engineers` page (live run, runs, how it is built, the model's full engine); station titles, summaries and narration in plain words; lesson files re-exported.

### Task 6: Check, README, pull request

- Laptop and phone, light and dark, keyboard, reduced motion; new README pictures; ADR 0007; full test run; self-review; pull request.
