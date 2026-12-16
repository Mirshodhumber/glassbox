import { describe, expect, it } from "vitest";

import { advanceReplay, MAX_FRAME_MS, traceAt, traceDurationMs } from "./replay";
import { makeRun, makeSpan } from "./test-trace";

const spans = [
  makeSpan("load", null, 0, 100, { output_preview: "rows", attributes: { rows: 10 } }),
  makeSpan("train", null, 100, 900, { attributes: { epochs_completed: 3 } }),
  makeSpan("epoch 1", "train", 200, 210),
  makeSpan("evaluate", null, 900, 1000),
];

describe("traceDurationMs", () => {
  it("runs from the run's start to its end", () => {
    expect(traceDurationMs(makeRun(1000), spans)).toBe(1000);
  });

  it("uses the latest span moment while the run has no end", () => {
    expect(traceDurationMs(makeRun(null), [makeSpan("a", null, 0, 300), makeSpan("b", null, 400, null)])).toBe(400);
  });

  it("is zero for a run with nothing recorded", () => {
    expect(traceDurationMs(makeRun(null), [])).toBe(0);
  });
});

describe("traceAt", () => {
  const run = makeRun(1000);

  it("shows only what had started, with unfinished steps running and their results hidden", () => {
    const { run: r, spans: s } = traceAt(run, spans, 150);
    expect(s.map((x) => x.id)).toEqual(["load", "train"]);
    expect(s[0]).toBe(spans[0]);
    expect(s[1]).toMatchObject({ status: "running", ended_at: null, duration_ms: null, attributes: {}, output_preview: null });
    expect(r).toMatchObject({ status: "running", ended_at: null, result: null, span_count: 2 });
  });

  it("at zero shows only the steps that start with the run", () => {
    expect(traceAt(run, spans, 0).spans.map((x) => x.id)).toEqual(["load"]);
  });

  it("returns the trace unchanged once the replay reaches the end", () => {
    const replayed = traceAt(run, spans, 5000);
    expect(replayed.run).toBe(run);
    expect(replayed.spans).toBe(spans);
  });

  it("treats a negative moment as the start", () => {
    expect(traceAt(run, spans, -50).spans.map((x) => x.id)).toEqual(["load"]);
  });

  it("handles a zero-length trace", () => {
    const empty = makeRun(0);
    expect(traceDurationMs(empty, [])).toBe(0);
    expect(traceAt(empty, [], 0)).toEqual({ run: empty, spans: [] });
  });
});

describe("advanceReplay", () => {
  it("moves forward by the frame time times the speed", () => {
    expect(advanceReplay(100, 16, 1)).toBe(116);
    expect(advanceReplay(100, 16, 10)).toBe(260);
  });

  it("counts a long gap (a tab in the background) as one short frame, so the replay resumes instead of jumping", () => {
    expect(advanceReplay(100, 5_000, 1)).toBe(100 + MAX_FRAME_MS);
  });

  it("never moves backwards", () => {
    expect(advanceReplay(100, -50, 4)).toBe(100);
  });
});
