# ADR 0001 — Everything is a trace

- **Status:** Accepted
- **Date:** 2026-12-15

## Context

Glassbox has to show many different things happening: a model loading data and training, a prediction
being explained, an AI assistant retrieving documents and calling tools, and pipelines from other
projects. Building a separate visualisation and storage path for each would multiply the code and make
the visuals easy to fake.

## Decision

Every piece of work is recorded as a **run** made of nested **spans**. A span has a name, a type
(`data`, `train`, `eval`, `predict`, `retrieval`, `llm`, `tool`), a status, start and end times, small
truncated previews of its input and output, and free-form measured attributes (loss, accuracy, token
counts…).

- The backend records spans with a `Tracer` as the work happens.
- Each span is stored and published as an event; the browser follows a run over Server-Sent Events.
- The frontend has one trace viewer that can draw any run, live or replayed.
- Other projects integrate by sending spans in the same shape.

## Consequences

- **Honest visuals:** what the viewer shows is the record of the real run, never a pre-made animation.
- **One viewer, one store, one stream** serve training, prediction, chat and external projects.
- The model mirrors OpenTelemetry, so exporting to standard observability tools later is natural.
- Previews must stay small (500 characters) so traces are cheap to store and safe to show publicly.
- Late joiners must be handled: the event stream replays stored spans before forwarding live events,
  subscribing first so nothing falls in between.
