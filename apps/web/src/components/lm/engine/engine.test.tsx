import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EngineMachine } from "./EngineMachine";
import { fakeRun } from "./fixture";
import { Gauges } from "./Gauges";
import { PartDetail } from "./PartDetail";
import { PARTS, groupOf, kindOf } from "./parts";
import { advance, retreat } from "./useEnginePlayback";
import { cellColour } from "./VectorStrip";

describe("stepping through the engine", () => {
  it("walks embed to pick, then the next token's embed, then stops", () => {
    expect(advance({ step: 0, part: 14 }, 2, 16)).toEqual({ step: 0, part: 15 });
    expect(advance({ step: 0, part: 15 }, 2, 16)).toEqual({ step: 1, part: 0 });
    expect(advance({ step: 1, part: 15 }, 2, 16)).toBeNull();
  });

  it("goes back from a token's first part to the previous token's pick", () => {
    expect(retreat({ step: 1, part: 0 }, 16)).toEqual({ step: 0, part: 15 });
    expect(retreat({ step: 0, part: 0 }, 16)).toBeNull();
  });
});

describe("parts", () => {
  it("knows every part's kind and group", () => {
    expect(kindOf("l2.norm1")).toBe("norm");
    expect(kindOf("final_norm")).toBe("norm");
    expect(kindOf("l1.add1")).toBe("add_attention");
    expect(kindOf("l1.add2")).toBe("add_feed_forward");
    expect(groupOf("embed")).toBe("in");
    expect(groupOf("l2.attention")).toBe("layer 2");
    expect(groupOf("pick")).toBe("out");
    for (const kind of Object.keys(PARTS)) expect(PARTS[kind as keyof typeof PARTS].formula.length).toBeGreaterThan(0);
  });

  it("colours positive green and negative pink, stronger when larger", () => {
    expect(cellColour(2, 2)).toContain("--color-edge) 100%");
    expect(cellColour(-1, 2)).toContain("--color-look-fill) 54%");
    expect(cellColour(0, 2)).toContain(" 8%");
  });
});

describe("PartDetail", () => {
  it("shows four heads for attention, each labelled by the tokens so far", () => {
    const run = fakeRun();
    const html = renderToStaticMarkup(<PartDetail run={run} step={1} part={2} />);
    expect(html.match(/<th scope="row"/g)).toHaveLength(4);
    expect(html.match(/<th scope="col"/g)).toHaveLength(3); // Once, upon, a
    expect(html).toContain("·upon");
    expect(html).toContain("katex");
  });

  it("at temperature 0, says the top token is always taken", () => {
    const html = renderToStaticMarkup(<PartDetail run={fakeRun(null)} step={0} part={15} />);
    expect(html).toContain("no random draw");
    expect(html).toContain("60.0%");
  });

  it("with a random draw, says where it landed", () => {
    const html = renderToStaticMarkup(<PartDetail run={fakeRun(0.42)} step={0} part={15} />);
    expect(html).toContain("0.420");
    expect(html).toContain("60.0% chance");
  });

  it("shows the token and position rows for embed, and 256 neurons for the feed-forward", () => {
    const run = fakeRun();
    expect(renderToStaticMarkup(<PartDetail run={run} step={0} part={0} />)).toContain("Position row for place 2 in the text");
    expect(renderToStaticMarkup(<PartDetail run={run} step={0} part={5} />)).toContain("The 256 neurons");
  });
});

describe("Gauges", () => {
  it("adds up the multiply-adds to the current part, and labels the slow replay", () => {
    const html = renderToStaticMarkup(<Gauges run={fakeRun()} step={0} part={2} />);
    expect(html).toContain(`${100 + 101 + 102} of`);
    expect(html).toContain("replayed slowly");
  });
});

describe("EngineMachine", () => {
  it("draws four groups side by side, on phones too", () => {
    const run = fakeRun();
    const html = renderToStaticMarkup(<EngineMachine step={run.steps[0]} active={3} onSelect={() => {}} />);
    expect(html).toContain("grid-cols-4");
    expect(html.match(/<section/g)).toHaveLength(4);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain(">·a</p>");
  });
});
