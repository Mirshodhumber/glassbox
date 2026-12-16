# ADR 0002 — Traces live in SQL: SQLite locally, Postgres in production

**Status:** accepted · **Date:** 2026-12-15

## Context

Phase 1 kept runs and spans in memory: a restart lost them, and two API instances could not share them.
Phase 2 adds per-epoch metrics (up to 2,000 values per run) and station pages that link to stored runs.
The design names Postgres as the record. This computer and many contributors' have no Postgres running,
and the demo host's free tier should not need one to boot.

## Decision

- **SQLAlchemy 2 Core tables + Alembic migrations**, async drivers: `aiosqlite` and `asyncpg`.
- **SQLite by default** (`GLASSBOX_DATABASE_URL` unset), **Postgres in CI and production**. One schema, one
  set of migrations for both. CI runs the whole test suite twice: once on SQLite, once on Postgres 16.
- **The schema only changes through migrations.** A test compares the migrated database with the declared
  tables and fails on any difference. The API migrates on startup (`GLASSBOX_AUTO_MIGRATE`, default on),
  because the free host has no release step; Alembic's version table makes a second run a no-op.
- **Creation order is a surrogate integer key** (`seq`), not a timestamp: spans started in the same
  microsecond still come back in order.
- **Metrics are buffered during a run and written once** when it ends; spans are written as they happen,
  because the live stream replays them.
- **Times are stored as UTC** and returned timezone-aware, even though SQLite drops the zone.

## Consequences

- Runs survive restarts; the trace viewer can replay any stored run.
- The in-process `EventBus` still carries live events, so live streaming needs a single API instance.
  Redis pub/sub replaces it when there is more than one (Phase 5, together with rate limits).
- SQLite serialises writes. Fine for a demo with at most three concurrent runs; production uses Postgres.
