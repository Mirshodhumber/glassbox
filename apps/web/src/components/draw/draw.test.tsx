import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { loadPainter } from "@/lib/pictures/fixture";

import { PictureMachine } from "./PictureTour";
import { atStep, COMPARE, START } from "./state";
import { LEARNING_NOTES, STEPS } from "./steps";

const painter = loadPainter("2024");
const older = loadPainter("2020");
const page = (start = {}) => renderToStaticMarkup(<PictureMachine painter={painter} older={older} start={start} />);
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/&#x27;/g, "'");

describe("before the machine has loaded", () => {
  it("shows the first step and the button that opens it", () => {
    const html = renderToStaticMarkup(<PictureMachine painter={null} />);
    expect(html).toContain("What is it drawing?");
    expect(html).toContain("Take the cover off");
  });

  it("says so when it can't load, and offers another try", () => {
    const html = renderToStaticMarkup(<PictureMachine painter={null} failed start={{ step: 1 }} />);
    expect(words(html)).toContain("didn't load");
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
    expect(words(main).replace(/Stable Diffusion/g, "a product")).not.toMatch(
      /\b(diffusion|denois\w*|latent|guidance|noise|timesteps?|sampl\w*|parameters?|neural|gradient|epsilon|velocity|transformer|tokens?|embeddings?|seed)\b/i,
    );
  });

  it.each(["\u{1F600}", "Привет", "<img src=x onerror=alert(x)>", "", "nine ".repeat(30)])("copes with the words %j", (prompt) => {
    const html = page({ step, prompt });
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
    expect(html).not.toContain("<img");
  });
});

describe("what you can do", () => {
  it("compares your guess with the words it was given", () => {
    expect(words(page({ step: 1, guess: "7" }))).toContain("You said 7 . It was asked for “a seven”. You saw it before the machine had finished.");
    expect(words(page({ step: 1, guess: "1" }))).not.toContain("You saw it");
  });

  it("says when it knows none of your words", () => {
    expect(words(page({ step: 4, prompt: "a cat" }))).toContain("It found no word it knows");
  });

  it("explains a dial at zero", () => {
    expect(words(page({ step: 4, push: 0 }))).toContain("At zero it ignores your words completely");
  });

  it("shows the 2020 recipe failing at one stop and both coming out from four", () => {
    expect(words(page({ step: 7, compared: 0 }))).toMatch(/0 of 100 come out.*100 of 100 come out/);
    expect(words(page({ step: 7, compared: COMPARE.indexOf(4) }))).toMatch(/100 of 100 come out.*100 of 100 come out/);
  });

  it("waits for the 2020 twin without breaking", () => {
    const html = renderToStaticMarkup(<PictureMachine painter={painter} start={{ step: 7 }} />);
    expect(html).toContain("Loading the 2020 twin");
  });

  it("has a note for every saved moment of training", () => {
    expect(LEARNING_NOTES).toHaveLength(painter.learning.length);
  });

  it("stops playing when you leave the step", () => {
    expect(atStep({ ...START, step: 3, playing: true, stop: 7, prompt: "a two", push: 4 }, 4)).toMatchObject({
      step: 4,
      playing: false,
      stop: 0,
      prompt: "a two",
      push: 4,
    });
  });
});
