# ADR 0003 — Narration is MDX compiled at build time, and its code excerpts are tested

- **Status:** Accepted
- **Date:** 2026-12-16

## Context

Phase 3 gives every station a plain-language explanation and a "Go deeper" panel with the math and the code
that runs it. That text is most of what a visitor reads, so it has to load instantly, work without the API
and without JavaScript, and be indexable. It also has to stay true: an explainer that quotes code which no
longer exists is worse than no explainer, and Glassbox's whole promise is that nothing on screen is invented.

The options were: text in the API (one more request before anything shows, and prose in Python strings);
text in React components (prose buried in JSX, hard to edit); or MDX files next to the code.

## Decision

- **One MDX file per station** in `content/journeys/<journey>/<station>.mdx`, outside both apps, written as
  prose with two small components: `<LookFor>` (what to notice in the scene) and `<GoDeeper>` (the math and
  the code, in a collapsed panel).
- **Compiled at build time by `@next/mdx`.** Station pages are prerendered, so the narration arrives as static
  HTML. It shows while station data loads and stays when the API is unreachable.
- **Math is typeset at build time** with remark-math and rehype-katex (`strict` and `throwOnError` on, so a
  broken formula fails the build). Only `$$…$$` is math: single dollars are left alone, because the prose is
  full of prices.
- **Code is highlighted at build time** with rehype-pretty-code (Shiki). Each block names its source file in
  its title, and the title links to that file on GitHub.
- **Excerpts are verbatim, and a test enforces it.** `content.test.ts` reads every code block, finds the file
  its title names, and fails unless the block appears in that file exactly (line endings normalised). It also
  checks that every station has its file, exactly one `GoDeeper` with math and code, and a `LookFor`.

## Consequences

- No client-side MDX, KaTeX or Shiki: their cost is paid once at build time, not by every visitor.
- Renaming or rewriting a quoted function breaks the build's tests until the narration is updated, which is
  the point.
- Narration changes need a rebuild and a deploy. For a portfolio site that changes with the code, that is the
  right trade; a CMS would only add a second source of truth.
- Excerpts must be contiguous lines of the real file. Where the full function is long, the narration quotes
  its first lines and says so, rather than editing it down.
