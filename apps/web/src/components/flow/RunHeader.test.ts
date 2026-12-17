import { describe, expect, it } from "vitest";

import { makeRun } from "@/lib/test-trace";

import { runState } from "./RunHeader";

describe("runState", () => {
  it("tells a stuck classifier apart from a finished or diverged run", () => {
    expect(runState(makeRun(10, { result: { accuracy: 0.1, stuck: true } as never }), false)).toEqual({ label: "Stuck", tone: "warn" });
    expect(runState(makeRun(10, { result: { diverged: true } as never }), false).label).toBe("Diverged");
    expect(runState(makeRun(10, { result: { accuracy: 0.96, stuck: false } as never }), false).label).toBe("Finished");
  });
});
