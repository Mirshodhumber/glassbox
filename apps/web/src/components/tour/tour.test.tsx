import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CONTEXT, END } from "@/lib/mini/engine";
import { loadEngine } from "@/lib/mini/fixture";
import { readSentence } from "@/lib/mini/words";

import { atStep, EXAMPLE, type Scene, START } from "./state";
import { isOver, LEARNING_NOTES, STEPS } from "./steps";
import { Machine } from "./Tour";

vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

const engine = loadEngine();
const page = (start = {}) => renderToStaticMarkup(<Machine engine={engine} start={start} />);
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const sceneFor = (text: string, change = {}): Scene => ({
  engine,
  sentence: readSentence(engine, text),
  state: { ...START, text, ...change },
  set: () => undefined,
});

describe("before the machine has loaded", () => {
  it("shows the first step, sentence and all", () => {
    const html = renderToStaticMarkup(<Machine engine={null} />);
    expect(html).toContain("What comes next?");
    expect(html).toContain("Take the cover off");
    for (const word of ["Lily", "scared", "gave", "big"]) expect(html).toContain(`>${word}</span>`);
  });

  it("says so when it can't load, and offers another try", () => {
    const html = renderToStaticMarkup(<Machine engine={null} failed start={{ step: 1 }} />);
    expect(html).toContain("didn&#x27;t load");
    expect(html).toContain("Try again");
  });
});

describe.each(STEPS.map((s, step) => ({ step, name: s.name })))("step $step: $name", ({ step, name }) => {
  it("shows the machine at work on the example", () => {
    const html = page({ step });
    expect(html).toContain(name);
    expect(html).toContain('aria-current="step"');
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });

  it("keeps engineers' words out of the main path", () => {
    const [main] = page({ step }).split("<details");
    expect(words(main)).not.toMatch(/\b(tokens?|embeddings?|attention|temperature|logits?|softmax|neurons?|parameters?|vectors?|transformer|gradient)\b/i);
  });

  it.each(["\u{1F600}", "Привет", "<img src=x onerror=alert(1)>", "a", "word ".repeat(60)])("copes with %j", (text) => {
    const html = page({ step, text });
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
    expect(html).not.toContain("<img");
  });
});

describe("what you can do", () => {
  it("compares your guess with the machine's", () => {
    expect(words(page({ step: 1, guess: "hug" }))).toContain("You said hug , and that is also its favourite, at 54%.");
    expect(words(page({ step: 1, guess: "spaceship" }))).toContain("That doesn't make you wrong".replace("'", "&#x27;"));
  });

  it("covers a word and says whether it mattered", () => {
    const gave = readSentence(engine, EXAMPLE).ids.findIndex((id) => engine.text(id) === " gave");
    expect(words(page({ step: 4, covered: gave }))).toMatch(/Without gave , “hug” +drops from 54% to 3%. That word mattered./);
  });

  it("ends a story at its last piece or when its memory is full", () => {
    expect(isOver(sceneFor(EXAMPLE))).toBe(false);
    expect(isOver(sceneFor(EXAMPLE, { story: [END] }))).toBe(true);
    const { length } = readSentence(engine, EXAMPLE).ids;
    expect(isOver(sceneFor(EXAMPLE, { story: Array(CONTEXT - length).fill(97) }))).toBe(true);
  });

  it("stops writing and clears the story when you leave the step", () => {
    const writing = { ...START, step: 7, story: [97, 98], writing: true, guess: "hug", heat: 1.4 };
    expect(atStep(writing, 8)).toMatchObject({ step: 8, story: [], writing: false, guess: "hug", heat: 1.4 });
  });

  it("has a note for every saved moment of training", () => {
    expect(LEARNING_NOTES).toHaveLength(engine.learning.length);
  });
});
