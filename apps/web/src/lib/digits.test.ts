import { describe, expect, it } from "vitest";

import { checkpointsFromSpans, describeNetwork, digitRunOutcome, mostConfused, strongestMap, topGuesses } from "./digits";
import { makeRun, makeSpan } from "./test-trace";

const span = (id: string, parent: string | null, name: string, attributes: Record<string, unknown>, start = 0) =>
  makeSpan(id, parent, start, start + 1, { name, attributes: attributes as never });

describe("checkpointsFromSpans", () => {
  it("reads the training checkpoints, in order, from a digits run", () => {
    const filters = Array.from({ length: 8 }, () => Array(9).fill(0.1));
    const spans = [
      span("t", null, "train", {}),
      span("b", "t", "step 94", { epoch: 1, step: 94, train_loss: 0.4, val_loss: 0.35, accuracy: 0.9, filters }, 2),
      span("a", "t", "step 47", { epoch: 1, step: 47, train_loss: 0.8, val_loss: 0.6, accuracy: 0.8, filters }, 1),
      span("x", null, "evaluate", { accuracy: 0.95 }),
    ];
    const points = checkpointsFromSpans(spans);
    expect(points.map((p) => p.step)).toEqual([47, 94]);
    expect(points[1]).toMatchObject({ epoch: 1, train_loss: 0.4, test_loss: 0.35, accuracy: 0.9 });
    expect(points[0].filters).toHaveLength(8);
  });

  it("ignores checkpoints that haven't finished", () => {
    const running = makeSpan("a", "t", 1, null, { name: "step 47", status: "running", attributes: {} as never });
    expect(checkpointsFromSpans([span("t", null, "train", {}), running])).toEqual([]);
  });
});

describe("digitRunOutcome", () => {
  it("names each way a run can end", () => {
    expect(digitRunOutcome(makeRun(10, { status: "ok", result: { accuracy: 0.965, stuck: false } as never }))).toEqual({
      tone: "ok",
      text: "Finished: 96.5% of the test digits read correctly.",
    });
    expect(digitRunOutcome(makeRun(10, { status: "ok", result: { accuracy: 0.1, stuck: true } as never }))?.tone).toBe("warn");
    expect(
      digitRunOutcome(makeRun(10, { status: "ok", result: { diverged: true, epochs_completed: 1 } as never }))?.text,
    ).toMatch(/overshot/);
    expect(digitRunOutcome(makeRun(10, { status: "running", ended_at: null, result: null }))).toBeNull();
  });
});

describe("reading a prediction", () => {
  const probabilities = [0.001, 0.002, 0.001, 0.003, 0.004, 0.001, 0.002, 0.975, 0.001, 0.01];

  it("ranks the guesses", () => {
    expect(topGuesses(probabilities, 2)).toEqual([
      { digit: 7, p: 0.975 },
      { digit: 9, p: 0.01 },
    ]);
  });

  it("finds the filter that responded most", () => {
    const quiet = new Uint8Array(4).fill(10);
    const loud = Uint8Array.from([200, 200, 0, 0]);
    expect(strongestMap([quiet, loud, quiet])).toBe(1);
  });

  it("describes the trip through the network in words", () => {
    const maps = [new Uint8Array(676).fill(1), new Uint8Array(676).fill(9)];
    expect(describeNetwork({ subject: "This 7", predicted: 7, probabilities, maps })).toBe(
      "This 7 goes in as 784 numbers. Pattern 2 finds the most. Then 1,352 spots vote: 97.5% for 7, then 1.0% for 9.",
    );
  });

  it("never says it is certain, and leaves out a runner-up with no real chance", () => {
    const sure = Array.from({ length: 10 }, (_, i) => (i === 7 ? 0.9999 : 0.0001 / 9));
    const maps = [new Uint8Array(676).fill(1)];
    expect(describeNetwork({ subject: "This 7", predicted: 7, probabilities: sure, maps })).toMatch(/vote: over 99\.9% for 7\.$/);
  });
});

describe("mostConfused", () => {
  it("finds the most common mistake, off the diagonal", () => {
    const confusion: number[][] = Array.from({ length: 10 }, (_, i) => Array.from({ length: 10 }, (_, j) => (i === j ? 90 : 0)));
    confusion[4][9] = 7;
    confusion[9][4] = 3;
    expect(mostConfused(confusion)).toEqual({ truth: 4, readAs: 9, count: 7 });
  });

  it("returns null when nothing was mixed up", () => {
    expect(mostConfused([[5, 0], [0, 5]])).toBeNull();
  });
});
