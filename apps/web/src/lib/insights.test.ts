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
  it("reads epoch and loss from epoch spans, in epoch order", () => {
    const spans = [
      span("train", {}),
      span("epoch 6", { epoch: 6, loss: 0.2 }, { parent_id: "train" }),
      span("epoch 1", { epoch: 1, loss: 0.9 }, { parent_id: "train" }),
    ];
    expect(lossCurve(spans)).toEqual([
      { epoch: 1, loss: 0.9 },
      { epoch: 6, loss: 0.2 },
    ]);
  });

  it("ignores spans without numeric epoch and loss", () => {
    expect(lossCurve([span("epoch x", { epoch: "1", loss: 0.5 })])).toEqual([]);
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
