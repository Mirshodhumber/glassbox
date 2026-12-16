import { describe, expect, it } from "vitest";

import { priceHsl } from "./charts";
import { clampedScale, gridValues, planeAt } from "./scene";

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
  it("runs from cool blue for cheap to warm amber for expensive", () => {
    expect(priceHsl(0, 0, 100)[0]).toBe(215);
    expect(priceHsl(100, 0, 100)[0]).toBe(35);
  });

  it("clamps values outside the range", () => {
    expect(priceHsl(-5, 0, 100)).toEqual(priceHsl(0, 0, 100));
  });
});
