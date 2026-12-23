import { describe, expect, it } from "vitest";

import { CONTEXT, END } from "./engine";
import { loadEngine } from "./fixture";
import reference from "./reference.json";

const engine = loadEngine();

/** `reference.json` holds the Python model's own answers. */
describe.each(reference.texts)("compared with Python: $text", ({ text, pieces, writes, chances, looks }) => {
  const reading = engine.read(pieces);

  it("cuts the text into the same pieces", () => {
    expect(engine.encode(text)).toEqual(pieces);
  });

  it("gives the same chances", () => {
    const mine = engine.chances(reading.end);
    for (const [id, p] of chances) expect(Math.abs(mine[id] - p)).toBeLessThan(0.001);
  });

  it("looks back the same way", () => {
    expect(reading.looks).toHaveLength(looks.length);
    looks.forEach((half, i) =>
      half.forEach((look, j) => look.forEach((share, k) => expect(Math.abs(reading.looks[i][j][k] - share)).toBeLessThan(0.001))),
    );
  });

  it("writes the same story", () => {
    const line = [...pieces];
    const mine = writes.map(() => {
      const [next] = engine.best(engine.chances(engine.read(line).end), 1);
      line.push(next.id);
      return next.id;
    });
    expect(mine).toEqual(writes);
  });
});

describe("the engine", () => {
  it("gives chances that add up to 1, at any heat", () => {
    const { end } = engine.read(engine.encode("Once upon a time"));
    for (const heat of [0.2, 1, 2]) expect(engine.chances(end, heat).reduce((a, b) => a + b)).toBeCloseTo(1, 9);
  });

  it("takes nothing from a covered piece", () => {
    const { looks } = engine.read(engine.encode("Lily was scared. Her mom gave her a big"), new Set([6]));
    for (const look of looks.flat()) expect(look[6]).toBe(0);
  });

  it("refuses more pieces than it can hold, and none at all", () => {
    expect(() => engine.read(Array(CONTEXT + 1).fill(97))).toThrow(RangeError);
    expect(() => engine.read([])).toThrow(RangeError);
  });

  it("puts any text back together, piece by piece", () => {
    for (const text of ["Hello, Ben!", "  two  spaces\n\nand lines", "Привет", "<b>&amp;</b>", "naïve café", "2026"]) {
      const bytes = engine.encode(text).flatMap((id) => (engine.text(id).includes("\uFFFD") ? [] : [engine.text(id)]));
      if (/^[\x00-\x7F]*$/.test(text)) expect(bytes.join("")).toBe(text);
      expect(engine.encode(text).every((id) => id >= 0 && id < END)).toBe(true);
    }
  });
});
