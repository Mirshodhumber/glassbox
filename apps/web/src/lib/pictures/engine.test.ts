import { describe, expect, it } from "vitest";

import { NO_WORD, PIXELS, type Recipe, timeline } from "./engine";
import { loadPainter } from "./fixture";
import { Static } from "./random";
import reference from "./reference.json";
import { readPrompt } from "./words";

const painters = { "2020": loadPainter("2020"), "2024": loadPainter("2024") };

const largestGap = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let most = 0;
  for (let i = 0; i < a.length; i++) most = Math.max(most, Math.abs(a[i] - b[i]));
  return most;
};

describe("the static", () => {
  it("matches the Python generator number for number", () => {
    const s = new Static(42);
    expect([s.even(), s.even(), s.even()]).toEqual([0.6011037519201636, 0.44829055899754167, 0.8524657934904099]);
  });

  it("looks like a bell curve", () => {
    const dots = new Static(1).picture(20_000);
    const mean = dots.reduce((a, b) => a + b, 0) / dots.length;
    const spread = Math.sqrt(dots.reduce((a, b) => a + (b - mean) ** 2, 0) / dots.length);
    expect(Math.abs(mean)).toBeLessThan(0.03);
    expect(Math.abs(spread - 1)).toBeLessThan(0.03);
  });
});

describe("the browser's picture machine is the Python one", () => {
  it.each(reference.answers.map((a) => [a.recipe, a] as const))("gives the same 784 answers (%s)", (recipe, a) => {
    const got = painters[recipe as Recipe].answer(new Static(3).picture(PIXELS), a.time, a.word);
    expect(largestGap(got, a.answer)).toBeLessThan(1e-5);
  });

  it.each(reference.drawings.map((d) => [`${d.recipe}, word ${d.word}, push ${d.push}, ${d.stops} stops`, d] as const))("draws the same picture (%s)", (_, d) => {
    const moments = painters[d.recipe as Recipe].draw(d.seed, d.word, d.push, d.stops);
    expect(moments.map((m) => m.time)).toEqual(d.times);
    expect(largestGap(moments[0].guess, d.firstGuess)).toBeLessThan(1e-5);
    expect(largestGap(moments[moments.length - 1].picture, d.picture)).toBeLessThan(1e-4);
  });
});

describe("the two recipes", () => {
  it("stop at the times they were trained on", () => {
    expect(timeline("2024", 4)).toEqual([1, 0.75, 0.5, 0.25]);
    expect(timeline("2020", 1)).toEqual([1]);
    expect(timeline("2020", 3)).toEqual([1, 0.501, 0.001]);
  });

  it("know the same words and carry what was saved in training", () => {
    for (const painter of Object.values(painters)) {
      expect(painter.weights).toBe(734_992);
      expect(painter.examples).toHaveLength(10);
      expect(painter.readable.stops).toEqual([1, 2, 4, 8, 16, 32, 64]);
      expect(painter.learning.length).toBeGreaterThan(3);
    }
  });
});

describe("reading what you ask for", () => {
  it.each([
    ["a seven", 7],
    ["Draw me a 3", 3],
    ["SEVEN or eight", 7],
    ["a cat", NO_WORD],
    ["", NO_WORD],
    ["<img src=x onerror=alert(1)>", 1],
  ])("%j means word %i", (text, word) => {
    expect(readPrompt(text).word).toBe(word);
  });
});
