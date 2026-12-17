import { describe, expect, it } from "vitest";

import { answerBlocks, inlineParts } from "./answer-text";

describe("answerBlocks", () => {
  it("splits paragraphs on blank lines and keeps single line breaks", () => {
    expect(answerBlocks("One.\nStill one.\n\nTwo.")).toEqual([
      { kind: "p", text: "One.\nStill one." },
      { kind: "p", text: "Two." },
    ]);
  });

  it("turns dash and number lines into lists, even right after a sentence", () => {
    expect(answerBlocks("Three things:\n- income\n- location\n\n1. first\n2) second")).toEqual([
      { kind: "p", text: "Three things:" },
      { kind: "ul", items: ["income", "location"] },
      { kind: "ol", items: ["first", "second"] },
    ]);
  });

  it("returns nothing for empty text", () => {
    expect(answerBlocks("  \n\n ")).toEqual([]);
  });
});

describe("inlineParts", () => {
  it("marks **bold** spans and leaves the rest as text", () => {
    expect(inlineParts("Income is **the** clue, **by far**.")).toEqual([
      { text: "Income is ", strong: false },
      { text: "the", strong: true },
      { text: " clue, ", strong: false },
      { text: "by far", strong: true },
      { text: ".", strong: false },
    ]);
    expect(inlineParts("no bold **here")).toEqual([{ text: "no bold **here", strong: false }]);
  });

  it("shows a bold span that is still being written as bold, without its asterisks", () => {
    expect(inlineParts("about **$406,7", true)).toEqual([
      { text: "about ", strong: false },
      { text: "$406,7", strong: true },
    ]);
    expect(inlineParts("about **", true)).toEqual([{ text: "about ", strong: false }]);
    expect(inlineParts("about **$406,7")).toEqual([{ text: "about **$406,7", strong: false }]);
  });
});
