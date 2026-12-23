import type { Span } from "@glassbox/api-client";
import { describe, expect, it } from "vitest";

import { priceHsl } from "./charts";
import { checkpointsFromSpans, clampedScale, errorSticks, gridValues, planeAt, robustRange, towerSegments } from "./scene";

function span(name: string, attributes: Span["attributes"], extra: Partial<Span> = {}): Span {
  return {
    id: name,
    run_id: "run",
    parent_id: "train",
    name,
    type: "train",
    status: "ok",
    started_at: "2026-12-16T10:00:00.000Z",
    ended_at: "2026-12-16T10:00:00.010Z",
    duration_ms: 10,
    attributes,
    input_preview: null,
    output_preview: null,
    error: null,
    ...extra,
  };
}

describe("clampedScale", () => {
  it("maps a domain onto a range", () => {
    const s = clampedScale([0, 10], [-2, 2]);
    expect(s(0)).toBe(-2);
    expect(s(5)).toBe(0);
    expect(s(10)).toBe(2);
  });

  it("clamps values outside the domain to the range", () => {
    const s = clampedScale([0, 10], [0, 3]);
    expect(s(-50)).toBe(0);
    expect(s(1e9)).toBe(3);
  });

  it("never returns a non-finite number", () => {
    const s = clampedScale([0, 10], [0, 3]);
    expect(s(Infinity)).toBe(3);
    expect(s(-Infinity)).toBe(0);
    expect(s(Number.NaN)).toBe(0);
  });

  it("puts everything in the middle when the domain is a single value", () => {
    expect(clampedScale([4, 4], [0, 2])(4)).toBe(1);
  });
});

describe("planeAt", () => {
  const model = { baseline: 200_000, coefficients: { income: 40_000, latitude: -30_000, age: 1_000 } };
  const means = { income: 4, latitude: 35, age: 28 };

  it("is the baseline when both features are at their mean", () => {
    expect(planeAt(model, means, "income", "latitude")(4, 35)).toBe(200_000);
  });

  it("adds each feature's coefficient times its distance from the mean", () => {
    const f = planeAt(model, means, "income", "latitude");
    expect(f(5, 35)).toBe(240_000);
    expect(f(4, 36)).toBe(170_000);
    expect(f(6, 33)).toBe(200_000 + 80_000 + 60_000);
  });
});

describe("gridValues", () => {
  it("samples a function on an evenly spaced grid, row by row", () => {
    const grid = gridValues((x, z) => x + 10 * z, [0, 2], [0, 1], 2);
    expect(grid).toHaveLength(9);
    expect(grid[0]).toEqual({ x: 0, z: 0, value: 0 });
    expect(grid[2]).toEqual({ x: 2, z: 0, value: 2 });
    expect(grid[8]).toEqual({ x: 2, z: 1, value: 12 });
  });
});

describe("priceHsl", () => {
  it("gets brighter as the price goes up, on dark glass", () => {
    const [cheap, middle, dear] = [0, 50, 100].map((price) => priceHsl(price, 0, 100)[2]);
    expect(cheap).toBeGreaterThan(0.25);
    expect(middle).toBeGreaterThan(cheap);
    expect(dear).toBeGreaterThan(middle);
  });

  it("clamps values outside the range", () => {
    expect(priceHsl(-5, 0, 100)).toEqual(priceHsl(0, 0, 100));
  });
});

describe("checkpointsFromSpans", () => {
  it("reads the model at each recorded epoch, in epoch order", () => {
    const spans = [
      span("train", { diverged: false }, { parent_id: null }),
      span("epoch 5", { epoch: 5, train_loss: 0.4, baseline: 201_000, coefficients: { median_income: 38_000, latitude: -30_000 } }),
      span("epoch 1", { epoch: 1, train_loss: 0.9, baseline: 150_000, coefficients: { median_income: 9_000, latitude: -7_000 } }),
    ];
    expect(checkpointsFromSpans(spans)).toEqual([
      { epoch: 1, trainLoss: 0.9, model: { baseline: 150_000, coefficients: { median_income: 9_000, latitude: -7_000 } } },
      { epoch: 5, trainLoss: 0.4, model: { baseline: 201_000, coefficients: { median_income: 38_000, latitude: -30_000 } } },
    ]);
  });

  it("skips spans still running or missing the model, and keeps only numeric coefficients", () => {
    const spans = [
      span("epoch 2", { epoch: 2, train_loss: 0.8 }),
      span("epoch 3", { epoch: 3, train_loss: 0.7, baseline: 1, coefficients: { a: 1 } }, { status: "running" }),
      span("epoch 4", { epoch: 4, train_loss: 0.6, baseline: 2, coefficients: { a: 2, b: "x" } }),
    ];
    expect(checkpointsFromSpans(spans)).toEqual([{ epoch: 4, trainLoss: 0.6, model: { baseline: 2, coefficients: { a: 2 } } }]);
  });

  it("returns nothing for a run that hasn't trained yet", () => {
    expect(checkpointsFromSpans([])).toEqual([]);
  });
});

describe("robustRange", () => {
  it("ignores the most extreme values at each end", () => {
    const values = [...Array.from({ length: 98 }, (_, i) => i + 1), -1_000, 1_000_000];
    expect(robustRange(values, 0.01)).toEqual([1, 98]);
  });

  it("widens a single value into a usable range", () => {
    expect(robustRange([5, 5, 5])).toEqual([4.5, 5.5]);
    expect(robustRange([])).toEqual([0, 1]);
  });
});

describe("towerSegments", () => {
  it("stacks the baseline, then each contribution in the order given, ending at the price", () => {
    expect(towerSegments(200_000, { median_income: 80_000, latitude: -15_000, house_age: 5_000 })).toEqual([
      { feature: "baseline", from: 0, to: 200_000 },
      { feature: "median_income", from: 200_000, to: 280_000 },
      { feature: "latitude", from: 280_000, to: 265_000 },
      { feature: "house_age", from: 265_000, to: 270_000 },
    ]);
  });

  it("is just the baseline when nothing contributes", () => {
    expect(towerSegments(150_000, {})).toEqual([{ feature: "baseline", from: 0, to: 150_000 }]);
  });
});

describe("errorSticks", () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ median_house_value: 100_000, predicted: 100_000 + (i + 1) * 10 * (i % 2 ? -1 : 1) }));

  it("keeps each row's actual price, prediction and signed error", () => {
    const [first, second] = errorSticks(rows);
    expect(first).toMatchObject({ actual: 100_000, predicted: 100_010, error: 10 });
    expect(second).toMatchObject({ actual: 100_000, predicted: 99_980, error: -20 });
  });

  it("scores severity against the 90th-percentile miss, capped at 1", () => {
    const sticks = errorSticks(rows);
    expect(sticks[4].severity).toBeCloseTo(50 / 90);
    expect(sticks[8].severity).toBe(1);
    expect(sticks[9].severity).toBe(1);
  });

  it("gives every stick zero severity when the model is perfect", () => {
    expect(errorSticks([{ median_house_value: 5, predicted: 5 }])[0].severity).toBe(0);
  });
});
