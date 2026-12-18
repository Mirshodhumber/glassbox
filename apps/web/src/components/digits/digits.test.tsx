import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ConfusionMatrix } from "./ConfusionMatrix";
import { PixelGrid } from "./PixelGrid";
import { ProbabilityBars } from "./ProbabilityBars";
import { WeightGrid } from "./WeightGrid";

describe("ProbabilityBars", () => {
  const probabilities = [0.01, 0, 0, 0, 0, 0, 0, 0.97, 0, 0.02];

  it("lists all ten digits with their probability, the winner marked", () => {
    const html = renderToStaticMarkup(<ProbabilityBars probabilities={probabilities} predicted={7} />);
    expect(html.match(/<li/g)).toHaveLength(10);
    expect(html).toContain("97.0%");
    expect(html).toMatch(/aria-current="true"[^>]*>[\s\S]*?7/);
  });
});

describe("ConfusionMatrix", () => {
  it("is a real table: a header of what was read and a row per true digit", () => {
    const confusion = Array.from({ length: 10 }, (_, i) => Array.from({ length: 10 }, (_, j) => (i === j ? 95 : i === 4 && j === 9 ? 5 : 0)));
    const html = renderToStaticMarkup(<ConfusionMatrix confusion={confusion} />);
    expect(html).toContain("<table");
    expect(html.match(/<th scope="row"/g)).toHaveLength(10);
    expect(html.match(/<th scope="col"/g)).toHaveLength(10);
    expect(html).toContain("4 read as 9: 5");
  });
});

describe("WeightGrid", () => {
  it("draws nine weights, describing each", () => {
    const html = renderToStaticMarkup(<WeightGrid weights={[1, -1, 0, 0.5, -0.5, 0, 0, 0, 0.2]} scale={1} label="Filter 1" />);
    expect(html.match(/<rect/g)).toHaveLength(9);
    expect(html).toContain('aria-label="Filter 1"');
    expect(html).toContain("−0.50");
  });
});

describe("PixelGrid", () => {
  it("is an image with a text label", () => {
    const html = renderToStaticMarkup(<PixelGrid pixels={new Uint8Array(784)} size={28} label="A handwritten 3" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="A handwritten 3"');
    expect(html).toContain('width="28"');
  });
});
