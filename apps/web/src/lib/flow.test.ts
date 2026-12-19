import { describe, expect, it } from "vitest";

import { flowSteps, resultSummary, stepSummary } from "./flow";
import { makeSpan } from "./test-trace";

const withAttrs = (attributes: Record<string, unknown>) =>
  makeSpan("s", null, 0, 1, { attributes: attributes as never });

describe("stepSummary", () => {
  it("prefers rows removed, then rows", () => {
    expect(stepSummary(withAttrs({ rows_before: 20640, rows_after: 19675, removed: 965 }))).toBe("−965 rows");
    expect(stepSummary(withAttrs({ rows: 20640, columns: ["a"] }))).toBe("20,640 rows");
  });

  it("describes a split, features, training and evaluation", () => {
    expect(stepSummary(withAttrs({ train_rows: 15660, test_rows: 3915 }))).toBe("15,660 train · 3,915 test");
    expect(stepSummary(withAttrs({ features: ["a", "b", "c"] }))).toBe("3 features");
    expect(stepSummary(withAttrs({ diverged: false, epochs_completed: 150 }))).toBe("150 epochs");
    expect(stepSummary(withAttrs({ diverged: true, epochs_completed: 14 }))).toBe("diverged at epoch 14");
    expect(stepSummary(withAttrs({ epoch: 1, train_loss: 0.626484 }))).toBe("loss 0.626");
    expect(stepSummary(withAttrs({ mae: 43329.17, r2: 0.6158 }))).toBe("R² 0.62");
  });

  it("describes the assistant's steps: passages, tokens and prices", () => {
    expect(stepSummary(withAttrs({ chunks: 3, top_score: 4.2 }))).toBe("3 passages");
    expect(stepSummary(withAttrs({ chunks: 1 }))).toBe("1 passage");
    expect(stepSummary(withAttrs({ model: "m", input_tokens: 1234, output_tokens: 56, cost_usd: 0.003 }))).toBe(
      "1,234 → 56 tokens",
    );
    expect(stepSummary(withAttrs({ price: 287412.4 }))).toBe("$287,412");
  });

  it("falls back to the first number it finds, or nothing", () => {
    expect(stepSummary(withAttrs({ label: "x", tokens: 1200 }))).toBe("tokens 1,200");
    expect(stepSummary(withAttrs({ label: "x" }))).toBeNull();
    expect(stepSummary(withAttrs({}))).toBeNull();
  });
});

describe("flowSteps", () => {
  it("lists top-level steps in start order, each with its direct children", () => {
    const steps = flowSteps([
      makeSpan("train", null, 100, 900),
      makeSpan("epoch 2", "train", 300, 310),
      makeSpan("load", null, 0, 100),
      makeSpan("epoch 1", "train", 200, 210),
      makeSpan("weights", "epoch 1", 205, 206),
    ]);
    expect(steps.map((s) => s.span.id)).toEqual(["load", "train"]);
    expect(steps[1].children.map((c) => c.id)).toEqual(["epoch 1", "epoch 2"]);
  });

  it("treats a step whose parent isn't in the trace as top level", () => {
    expect(flowSteps([makeSpan("orphan", "gone", 0, 1)]).map((s) => s.span.id)).toEqual(["orphan"]);
  });
});

describe("resultSummary", () => {
  it("leads with the usual scores", () => {
    expect(resultSummary({ r2: 0.6158, mae: 43329.17, rmse: 59219.72, coefficients: { a: 1 } })).toBe("R² 0.62 · MAE 43,329 · RMSE 59,220");
  });

  it("says when a run diverged", () => {
    expect(resultSummary({ diverged: true, epochs_completed: 14 })).toBe("Diverged at epoch 14");
  });

  it("falls back to the first three numbers, or nothing", () => {
    expect(resultSummary({ answer: "hi", tokens: 120, cost: 0.0042, a: 1, b: 2 })).toBe("tokens 120 · cost 0.0042 · a 1");
    expect(resultSummary({ answer: "hi" })).toBeNull();
    expect(resultSummary(null)).toBeNull();
  });
});

describe("resultSummary for answers", () => {
  it("counts model calls and tools, and says what the answer cost", () => {
    const result = { answer: "x", model_calls: 2, tool_calls: ["explain_prediction"], cost_usd: 0.0042 };
    expect(resultSummary(result)).toBe("2 model calls · 1 tool · $0.0042");
    expect(resultSummary({ answer: "x", model_calls: 1, tool_calls: [], cost_usd: 0.012 })).toBe("1 model call · no tools · $0.012");
  });
});

describe("digits runs", () => {
  it("summarises each step of a digits run", () => {
    expect(stepSummary(withAttrs({ train_images: 6000, test_images: 1000, image_size: [28, 28] }))).toBe(
      "6,000 train · 1,000 test images",
    );
    expect(stepSummary(withAttrs({ layers: [], parameters: 13610 }))).toBe("13,610 weights");
    expect(stepSummary(withAttrs({ epoch: 1, step: 47, train_loss: 0.5123, accuracy: 0.9312 }))).toBe(
      "loss 0.512 · 93% right",
    );
    expect(stepSummary(withAttrs({ diverged: false, epochs_completed: 3, stuck: true }))).toBe("stuck at guessing");
    expect(stepSummary(withAttrs({ accuracy: 0.965, baseline_accuracy: 0.1 }))).toBe("96.5% right");
    expect(stepSummary(withAttrs({ predicted: 7, confidence: 0.9934 }))).toBe("reads 7 (99%)");
  });

  it("summarises a digits result", () => {
    expect(resultSummary({ accuracy: 0.965, stuck: false, baseline_accuracy: 0.1 })).toBe("Accuracy 96.5%");
    expect(resultSummary({ accuracy: 0.1, stuck: true })).toBe("Stuck at guessing · accuracy 10.0%");
  });
});

describe("language-model runs", () => {
  it("says which token each step picked and how likely it was", () => {
    expect(stepSummary(withAttrs({ token_in: " dog", picked: " was", probability: 0.2142, multiply_adds: 168448 }))).toBe('picked " was" · 21%');
    expect(stepSummary(withAttrs({ token_in: ".", picked: "\n", probability: 0.004, multiply_adds: 168448 }))).toBe('picked "\\n" · <1%');
    expect(stepSummary(withAttrs({ multiply_adds: 199552 }))).toBe("199,552 multiply-adds");
  });

  it("summarises what a run wrote", () => {
    expect(resultSummary({ text: " was very happy.", tokens: 8, stopped: "length", compute_ms: 21.4 })).toBe("Wrote 8 tokens in 21 ms");
    expect(resultSummary({ text: " The end.", tokens: 3, stopped: "end_of_story", compute_ms: 9 })).toBe("Wrote 3 tokens in 9 ms · ended the story");
  });
});
