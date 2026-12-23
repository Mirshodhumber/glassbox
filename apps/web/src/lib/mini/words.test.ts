import { describe, expect, it } from "vitest";

import { loadEngine } from "./fixture";
import reference from "./reference.json";
import { chanceOf, draw, favourites, groupWords, looksBack, matches, MOST_PIECES, multiplications, readSentence, sayPercent, shown } from "./words";

const engine = loadEngine();
const example = readSentence(engine, "Lily was scared. Her mom gave her a big");

describe("a sentence", () => {
  it("has a favourite next word, and its chance", () => {
    expect(example.favourites[0].word).toBe(" hug");
    expect(sayPercent(example.favourites[0].p)).toBe("54%");
  });

  it("changes its favourite when the word that mattered is covered", () => {
    const gave = example.ids.findIndex((id) => engine.text(id) === " gave");
    const covered = engine.chances(engine.read(example.ids, new Set([gave])).end);
    expect(covered[example.favourites[0].id]).toBeLessThan(0.05);
  });

  it("shares its looks out to 100%", () => {
    expect(looksBack(example.reading).reduce((a, b) => a + b)).toBeCloseTo(1, 6);
  });

  it("gives a one-piece guess the same chance as in the list", () => {
    expect(chanceOf(engine, "hug", example.ids)).toBeCloseTo(example.favourites[0].p, 9);
  });

  it.each(["\u{1F600}", "Привет, мир", "<img src=x onerror=alert(1)>", "a", "7", "word ".repeat(80)])("copes with %j", (text) => {
    const s = readSentence(engine, text);
    expect(s.ids.length).toBeGreaterThan(0);
    expect(s.ids.length).toBeLessThanOrEqual(MOST_PIECES);
    expect(s.chances.every(Number.isFinite)).toBe(true);
    expect(s.favourites.every((f) => f.p > 0 && f.p <= 1)).toBe(true);
  });
});

describe("words", () => {
  it("keeps the pieces of one word together", () => {
    const ids = engine.encode(" unhappiness is");
    const groups = groupWords(engine, ids);
    expect(groups).toHaveLength(2);
    expect(groups[0].map((i) => shown(engine, ids[i])).join("")).toBe("unhappiness");
  });

  it("finishes a piece into a word only while it is inside one", () => {
    for (const f of favourites(engine, example.chances, example.ids)) expect(f.word.startsWith(f.text)).toBe(true);
  });

  it("sorts other words from most to least alike, without the word itself", () => {
    const [id] = engine.encode(" mom");
    const all = matches(engine, id);
    expect(all[0].likeness).toBeGreaterThan(all[all.length - 1].likeness);
    expect(all.some((m) => shown(engine, m.id).toLowerCase() === "mom")).toBe(false);
  });

  it("counts multiplications the way the Python engine does", () => {
    for (const [n, count] of Object.entries(reference.multiplications)) expect(multiplications(Number(n))).toBe(count);
  });

  it("draws the likeliest piece for a low number and never misses", () => {
    expect(draw([0.2, 0.7, 0.1], 0)).toBe(1);
    expect(draw([0.2, 0.7, 0.1], 0.75)).toBe(0);
    expect(draw([0.2, 0.7, 0.1], 0.999999)).toBe(2);
    expect(draw([0.5, 0.5], 1)).toBe(0);
  });

  it("never says certain or never", () => {
    expect([1, 0.9999, 0.54, 0.0101, 0.005, 0.00001].map(sayPercent)).toEqual(["over 99%", "over 99%", "54%", "1%", "under 1%", "under 0.1%"]);
  });
});
