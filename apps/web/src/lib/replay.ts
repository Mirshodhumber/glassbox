import type { Run, Span } from "@glassbox/api-client";

import { spanEndMs, spanStartMs } from "./trace";

/** How long a trace lasts: from the run's start to its end, or to the latest moment recorded so far. */
export function traceDurationMs(run: Run, spans: Span[]): number {
  const start = Date.parse(run.started_at);
  const end = run.ended_at
    ? Date.parse(run.ended_at)
    : Math.max(start, ...spans.map((s) => spanEndMs(s) ?? spanStartMs(s)));
  return Math.max(0, end - start);
}

/**
 * The trace as it stood `elapsedMs` into the run, for replay.
 *
 * Only steps that had started are shown. A step that hadn't finished is shown running, without
 * the results it recorded later. Nothing is invented: every value comes from the stored trace.
 */
export function traceAt(run: Run, spans: Span[], elapsedMs: number): { run: Run; spans: Span[] } {
  if (elapsedMs >= traceDurationMs(run, spans)) return { run, spans };
  const now = Date.parse(run.started_at) + Math.max(0, elapsedMs);
  const visible = spans
    .filter((s) => spanStartMs(s) <= now)
    .map((s): Span => {
      const end = spanEndMs(s);
      if (end !== null && end <= now) return s;
      return { ...s, status: "running", ended_at: null, duration_ms: null, attributes: {}, output_preview: null, error: null };
    });
  return {
    run: { ...run, status: "running", ended_at: null, duration_ms: null, result: null, error: null, span_count: visible.length },
    spans: visible,
  };
}

/** The longest stretch one animation frame may advance a replay, in ms of wall time. */
export const MAX_FRAME_MS = 100;

/**
 * Where a replay is after one more animation frame. A long gap between frames (the tab was in
 * the background) counts as one short frame, so the replay picks up where it was instead of
 * jumping ahead.
 */
export function advanceReplay(elapsedMs: number, frameMs: number, speed: number): number {
  return elapsedMs + Math.min(Math.max(frameMs, 0), MAX_FRAME_MS) * speed;
}
