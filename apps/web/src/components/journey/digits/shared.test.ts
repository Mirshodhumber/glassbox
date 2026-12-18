import { describe, expect, it } from "vitest";

import { percent } from "./shared";

describe("percent", () => {
  it("rounds ordinary shares", () => {
    expect(percent(0.965)).toBe("96.5%");
    expect(percent(0.1, 0)).toBe("10%");
    expect(percent(1)).toBe("100.0%");
    expect(percent(0)).toBe("0.0%");
  });

  it("never rounds a doubt away: below 1 is never shown as 100%", () => {
    expect(percent(0.9996)).toBe(">99.9%");
    expect(percent(0.996, 0)).toBe(">99%");
  });

  it("never rounds a chance away: above 0 is never shown as 0%", () => {
    expect(percent(0.0004)).toBe("<0.1%");
  });
});
