# ADR 0007 — The home page runs the model in the browser

- **Status:** Accepted
- **Date:** 2026-12-23

## Context

The home page became a ten-step tour for people outside tech: guess the next word, then watch a real
language model guess it. Each step reacts to the visitor: cover a word, type a sentence, turn a dial, let it
write. The model already ran on the API ([ADR 0005](0005-token-engine-ships-trained-weights.md)), but the free
API sleeps, and a first-time visitor who waits a minute has left.

## Decision

- **The browser runs the model itself.** `src/lib/mini/engine.ts` is the same transformer in plain
  TypeScript, with no library: 2 layers, 4 heads, 168,576 weights.
- **One generated file holds it.** `scripts/export_browser_model.py` writes `public/model/mini.json`: weights
  at half precision, the word pieces, and the samples saved during training. It is 459 KB, about 340 KB
  compressed.
- **Python stays the source of truth.** The same script writes the Python engine's answers for four texts,
  one of them with an emoji and digits. Website tests require the same pieces, the same written story, and
  every chance and look within 0.001. An API test fails if either file is out of date.
- **The API keeps the full version.** `/journeys/language-model` still records every matrix as a trace, for
  engineers.

## Consequences

- The tour answers at once, works while the API sleeps, and sends nothing a visitor types to a server.
- There are two engines to keep in step. The tests above do that; a change to the model means running the
  export script.
- Half precision moves a chance by less than 0.0003, so the page rounds to whole percents.
