import { describe, expect, it } from "vitest";

import { extent, histogramBars, linearScale, priceColor, ticks } from "./charts";

describe("linearScale", () => {
  it("maps a domain onto a range, including flipped ranges", () => {
    const y = linearScale([0, 10], [100, 0]);
    expect(y(0)).toBe(100);
    expect(y(5)).toBe(50);
    expect(y(10)).toBe(0);
  });

  it("puts everything in the middle when the domain is a single value", () => {
    expect(linearScale([3, 3], [0, 10])(3)).toBe(5);
  });
});

describe("extent", () => {
  it("returns min and max, and a safe default for no values", () => {
    expect(extent([3, -1, 7])).toEqual([-1, 7]);
    expect(extent([])).toEqual([0, 1]);
  });
});

describe("histogramBars", () => {
  it("gives one bar per bin, the tallest filling the height", () => {
    const bars = histogramBars({ edges: [0, 1, 2, 3], counts: [2, 4, 1] }, 300, 100);
    expect(bars).toHaveLength(3);
    expect(bars[1]).toMatchObject({ x: 100, width: 100, height: 100, y: 0, count: 4, from: 1, to: 2 });
    expect(bars[0].height).toBe(50);
  });

  it("draws empty bins with zero height", () => {
    expect(histogramBars({ edges: [0, 1], counts: [0] }, 10, 10)[0].height).toBe(0);
  });
});

describe("ticks", () => {
  it("returns evenly spaced values including both ends", () => {
    expect(ticks([0, 100], 5)).toEqual([0, 25, 50, 75, 100]);
  });
});

describe("priceColor", () => {
  it("goes from cool to warm as price rises, clamped at the ends", () => {
    expect(priceColor(0, 0, 100)).toBe(priceColor(-50, 0, 100));
    expect(priceColor(100, 0, 100)).not.toBe(priceColor(0, 0, 100));
    expect(priceColor(50, 0, 100)).toMatch(/^hsl\(/);
  });
});
