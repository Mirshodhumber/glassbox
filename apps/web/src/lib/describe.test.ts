import { describe, expect, it } from "vitest";

import {
  correlation,
  describeClean,
  describeData,
  describeEvaluate,
  describeFeatures,
  describePredict,
  describeTrain,
  formatLoss,
  median,
} from "./describe";

describe("median and correlation", () => {
  it("finds the middle value", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBe(0);
  });

  it("measures how two columns move together", () => {
    expect(correlation([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(correlation([1, 2, 3], [6, 4, 2])).toBeCloseTo(-1);
    expect(correlation([1, 1, 1], [1, 2, 3])).toBe(0);
  });
});

describe("scene descriptions", () => {
  it("describes the data map with counts and the price range", () => {
    const text = describeData([{ value: 100_000 }, { value: 200_000 }, { value: 500_001 }], 20_640);
    expect(text).toContain("3 of 20,640 neighbourhoods");
    expect(text).toContain("$100,000");
    expect(text).toContain("$500,001");
    expect(text).toContain("$200,000");
  });

  it("describes which rows the cleaning rules remove", () => {
    const points = [
      { removed_by: null },
      { removed_by: null },
      { removed_by: "drop_capped_prices" },
      { removed_by: "drop_implausible_rooms" },
    ];
    const titles = { drop_capped_prices: "Capped prices", drop_implausible_rooms: "Implausible rooms" };
    expect(describeClean(points, new Set(), titles)).toContain("2 kept neighbourhoods and 2 removed ones");
    const applied = describeClean(points, new Set(["drop_capped_prices"]), titles);
    expect(applied).toContain("Capped prices: 1 row removed");
    expect(applied).toContain("Implausible rooms: 1 row highlighted");
  });

  it("describes a feature scatter with each axis's correlation", () => {
    const rows = [
      { median_income: 1, latitude: 3, median_house_value: 10 },
      { median_income: 2, latitude: 2, median_house_value: 20 },
      { median_income: 3, latitude: 1, median_house_value: 30 },
    ];
    const text = describeFeatures(rows, "median_income", "latitude", "median_house_value");
    expect(text).toContain("3 neighbourhoods");
    expect(text).toContain("Median income across");
    expect(text).toContain("Latitude deep");
    expect(text).toContain("Median income 1.00");
    expect(text).toContain("Latitude −1.00");
  });

  it("describes the model's surface at an epoch", () => {
    const model = { baseline: 200_000, coefficients: { median_income: 41_200, latitude: -39_800 } };
    const text = describeTrain({ epoch: 37, total: 150, model, x: "median_income", z: "latitude", loss: 0.5123 });
    expect(text).toContain("Round 37 of 150");
    expect(text).toContain("rises $41,200 for each +1 of Median income");
    expect(text).toContain("falls $39,800 for each +1 of Latitude");
    expect(text).toContain("0.512");
  });

  it("describes how far off the test predictions are", () => {
    const rows = [
      { median_house_value: 100, predicted: 110 },
      { median_house_value: 200, predicted: 170 },
      { median_house_value: 300, predicted: 300 },
    ];
    const text = describeEvaluate(rows);
    expect(text).toContain("3 test neighbourhoods");
    expect(text).toContain("within $10");
    expect(text).toContain("biggest miss is $30");
  });

  it("walks through a prediction from baseline to price", () => {
    const text = describePredict(200_000, { median_income: 80_000, latitude: -15_000 }, 265_000);
    expect(text).toContain("starts at $200,000, the average");
    expect(text.indexOf("Median income adds $80,000")).toBeLessThan(text.indexOf("Latitude takes away $15,000"));
    expect(text).toContain("$265,000");
  });
});

describe("formatLoss", () => {
  it("shows ordinary losses to three decimals", () => {
    expect(formatLoss(0.51234)).toBe("0.512");
  });

  it("switches to scientific notation once a run blows up", () => {
    expect(formatLoss(8.9e41)).toBe("8.9e+41");
    expect(formatLoss(1234)).toBe("1.2e+3");
  });

  it("shows a dash when there is no loss yet", () => {
    expect(formatLoss(Number.NaN)).toBe("none yet");
  });
});
