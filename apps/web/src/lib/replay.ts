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
