import type { Span } from "@glassbox/api-client";
import { describe, expect, it } from "vitest";

import { buildSpanTree, flattenTree, timelineBar, upsertSpan } from "./trace";

function span(id: string, parent: string | null, startMs: number, endMs: number | null = startMs + 10): Span {
  return {
    id,
    run_id: "run",
    parent_id: parent,
    name: id,
    type: "data",
    status: endMs === null ? "running" : "ok",
    started_at: new Date(startMs).toISOString(),
    ended_at: endMs === null ? null : new Date(endMs).toISOString(),
    duration_ms: endMs === null ? null : endMs - startMs,
    attributes: {},
    input_preview: null,
    output_preview: null,
    error: null,
  };
}

describe("buildSpanTree", () => {
  it("nests children under their parent and sets depth", () => {
    const tree = buildSpanTree([span("root", null, 0), span("child", "root", 5), span("leaf", "child", 6)]);
    expect(tree).toHaveLength(1);
    expect(tree[0].depth).toBe(0);
    expect(tree[0].children[0].id).toBe("child");
    expect(tree[0].children[0].children[0].depth).toBe(2);
  });

  it("orders siblings by start time even if they arrive out of order", () => {
    const tree = buildSpanTree([span("b", null, 20), span("a", null, 10)]);
    expect(tree.map((n) => n.id)).toEqual(["a", "b"]);
  });

  it("treats a span whose parent is missing as a root", () => {
    const tree = buildSpanTree([span("orphan", "gone", 0)]);
    expect(tree.map((n) => n.id)).toEqual(["orphan"]);
    expect(tree[0].depth).toBe(0);
  });
});

describe("flattenTree", () => {
  it("lists spans depth-first", () => {
    const tree = buildSpanTree([
      span("a", null, 0),
      span("a1", "a", 1),
      span("a2", "a", 2),
      span("b", null, 3),
    ]);
    expect(flattenTree(tree).map((n) => n.id)).toEqual(["a", "a1", "a2", "b"]);
  });
});

describe("timelineBar", () => {
  it("covers the whole track for a span as long as the run", () => {
    expect(timelineBar(span("s", null, 1000, 2000), 1000, 2000)).toEqual({ leftPct: 0, widthPct: 100 });
  });

  it("gives a zero-length span a visible minimum width", () => {
    expect(timelineBar(span("s", null, 1500, 1500), 1000, 2000)).toEqual({ leftPct: 50, widthPct: 0.5 });
  });

  it("stretches a running span to the current end of the track", () => {
    expect(timelineBar(span("s", null, 1500, null), 1000, 2000)).toEqual({ leftPct: 50, widthPct: 50 });
  });

  it("does not divide by zero for an instant run", () => {
    expect(timelineBar(span("s", null, 1000, 1000), 1000, 1000)).toEqual({ leftPct: 0, widthPct: 100 });
  });
});

describe("upsertSpan", () => {
  it("replaces a span with the same id and keeps its position", () => {
    const first = [span("a", null, 0, null), span("b", null, 1)];
    const updated = upsertSpan(first, span("a", null, 0, 50));
    expect(updated.map((s) => s.id)).toEqual(["a", "b"]);
    expect(updated[0].status).toBe("ok");
  });

  it("appends a new span", () => {
    expect(upsertSpan([span("a", null, 0)], span("b", null, 1)).map((s) => s.id)).toEqual(["a", "b"]);
  });
});
