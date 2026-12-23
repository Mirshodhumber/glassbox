# ADR 0006 — Lessons ship with the website, so the site works while the API sleeps

- **Status:** Accepted
- **Date:** 2026-12-22

## Context

The public site runs on free plans: the website on Vercel, the API on Render. Render's free service has a
tenth of a processor and 512 MB of memory, stops after 15 minutes without traffic, and keeps no files
between starts. Before this decision every lesson page waited for the API, and the API trained the digits
network each time it started: about 10 seconds of processor time on a laptop, so potentially minutes there.

## Decision

- **Lesson data is static files.** `scripts/export_lessons.py` writes what the API answers for each journey
  and station to `apps/web/public/lessons`. The pages read those files; the API is asked only for live work
  (training, predictions, the token engine, runs).
- **The digits network ships trained**, like the token engine's weights ([ADR 0005](0005-token-engine-ships-trained-weights.md)).
  `scripts/train_digits_reference.py` writes `reference.npz` (about 60 KB) with the weights and every
  measurement the stations show.
- **Tests keep both honest.** One trains the digits network again and compares it with the shipped file. One
  rebuilds every lesson and compares it with the committed file. Numbers may differ by 1%, because
  processors round differently; the engine example's timings are not compared.
- **The Anthropic library loads only when the assistant is on.** Importing it was most of the start-up time.
- **The site wakes the API and says so.** Any page pings `/health` on arrival. If no answer comes within 2.5
  seconds a notice explains the wait, and whatever failed in the meantime is loaded again once it is up.
- **Limits for strangers**, all off by default for local use: live runs per visitor per hour, and leaving
  runs that hold a visitor's text off the public runs list.

## Consequences

- Lessons open at once, whether or not the API is awake.
- Changing what a station shows, or the digits model, means running an export script. A test fails until then.
- About 1.2 MB of generated JSON is committed.
- Run history on the hosted site is temporary: SQLite lives on the service's own disk, so a restart clears it
  and a link to a run stops working. Setting `GLASSBOX_DATABASE_URL` to a Postgres database fixes that when
  it is worth having one.
