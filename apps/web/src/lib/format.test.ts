import { describe, expect, it } from "vitest";

import { formatCompactMoney, formatFeature, formatNumber, formatSigned, timeAgo } from "./format";

describe("formatFeature", () => {
  it("names every Journey 1 feature in plain words", () => {
    expect(formatFeature("median_income")).toBe("Median income");
    expect(formatFeature("people_per_household")).toBe("People per household");
  });

  it("falls back to the raw name for unknown features", () => {
    expect(formatFeature("mystery")).toBe("mystery");
  });
});

describe("number formats", () => {
  it("shortens big prices", () => {
    expect(formatCompactMoney(452600)).toBe("$453K");
    expect(formatCompactMoney(1_200_000)).toBe("$1.2M");
  });

  it("keeps a sensible number of digits", () => {
    expect(formatNumber(20640)).toBe("20,640");
    expect(formatNumber(0.20512)).toBe("0.205");
    expect(formatNumber(3.8706)).toBe("3.87");
  });

  it("signs values and uses a real minus", () => {
    expect(formatSigned(0.42)).toBe("+0.42");
    expect(formatSigned(-0.69)).toBe("−0.69");
  });
});

describe("timeAgo", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it("reads like a person would say it", () => {
    expect(timeAgo(ago(20_000), now)).toBe("just now");
    expect(timeAgo(ago(3 * 60_000), now)).toBe("3 min ago");
    expect(timeAgo(ago(2 * 3_600_000), now)).toBe("2 h ago");
    expect(timeAgo(ago(3 * 86_400_000), now)).toBe("Dec 13");
  });

  it("says nothing before the clock is known", () => {
    expect(timeAgo(ago(1000), 0)).toBe("");
  });
});
