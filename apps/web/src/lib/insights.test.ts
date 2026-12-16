import type { Span } from "@glassbox/api-client";
import { describe, expect, it } from "vitest";

import { lossCurve, predictionInsight } from "./insights";

function span(name: string, attributes: Span["attributes"], extra: Partial<Span> = {}): Span {
  return {
    id: name,
    run_id: "run",
    parent_id: null,
    name,
    type: "train",
    status: "ok",
    started_at: "2026-12-15T10:00:00.000Z",
    ended_at: "2026-12-15T10:00:00.010Z",
    duration_ms: 10,
    attributes,
    input_preview: null,
    output_preview: null,
    error: null,
    ...extra,
  };
}

describe("lossCurve", () => {
  it("reads epoch, training and validation loss from epoch spans, in epoch order", () => {
    const spans = [
      span("train", {}),
      span("epoch 6", { epoch: 6, train_loss: 0.2, val_loss: 0.25 }, { parent_id: "train" }),
      span("epoch 1", { epoch: 1, train_loss: 0.9, val_loss: 0.95 }, { parent_id: "train" }),
    ];
    expect(lossCurve(spans)).toEqual([
      { epoch: 1, loss: 0.9, val: 0.95 },
      { epoch: 6, loss: 0.2, val: 0.25 },
    ]);
  });

  it("leaves validation loss out when a span has none", () => {
    expect(lossCurve([span("epoch 1", { epoch: 1, train_loss: 0.5 })])).toEqual([{ epoch: 1, loss: 0.5 }]);
  });

  it("ignores spans without numeric epoch and training loss", () => {
    expect(lossCurve([span("epoch x", { epoch: "1", train_loss: 0.5 })])).toEqual([]);
  });
});

describe("predictionInsight", () => {
  it("returns price, baseline and contributions sorted by impact", () => {
    const predict = span(
      "predict_example",
      { baseline: 300000, contributions: { size_m2: 20000, rooms: 5000, age_years: -30000 } },
      { type: "predict", output_preview: '{"price": 295000}' },
    );
    expect(predictionInsight([predict])).toEqual({
      price: 295000,
      baseline: 300000,
      contributions: [
        { feature: "age_years", value: -30000 },
        { feature: "size_m2", value: 20000 },
        { feature: "rooms", value: 5000 },
      ],
    });
  });

  it("is null until the prediction step has finished", () => {
    const running = span("predict_example", {}, { status: "running", output_preview: null });
    expect(predictionInsight([running])).toBeNull();
  });
});
