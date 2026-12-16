import type { Run, Span } from "@glassbox/api-client";

/** Builders for trace tests. Times are milliseconds after T0. */
export const T0 = Date.parse("2026-12-16T12:00:00Z");

export function at(ms: number): string {
  return new Date(T0 + ms).toISOString();
}

export function makeSpan(id: string, parent: string | null, start: number, end: number | null, extra: Partial<Span> = {}): Span {
  return {
    id,
    run_id: "run",
    parent_id: parent,
    name: id,
    type: "data",
    status: end === null ? "running" : "ok",
    started_at: at(start),
    ended_at: end === null ? null : at(end),
    duration_ms: end === null ? null : end - start,
    attributes: {},
    input_preview: null,
    output_preview: null,
    error: null,
    ...extra,
  };
}

export function makeRun(end: number | null, extra: Partial<Run> = {}): Run {
  return {
    id: "run",
    kind: "train",
    name: "A run",
    status: end === null ? "running" : "ok",
    params: {},
    started_at: at(0),
    ended_at: end === null ? null : at(end),
    duration_ms: end,
    span_count: 0,
    result: end === null ? null : { r2: 0.6 },
    error: null,
    ...extra,
  };
}
