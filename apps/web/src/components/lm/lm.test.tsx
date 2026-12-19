import type { LmLearningStation } from "@glassbox/api-client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LmLearningView } from "../journey/lm/LmLearningView";
import { stageLabel } from "../journey/lm/LmTokensView";
import { TokenChips, showToken } from "./TokenChips";

describe("TokenChips", () => {
  it("draws a leading space as a dot and shows each id", () => {
    const html = renderToStaticMarkup(<TokenChips tokens={[{ id: 434, text: " upon" }]} />);
    expect(html).toContain("·upon");
    expect(html).toContain("434");
  });

  it("names the end-of-story token and shows newlines", () => {
    expect(showToken("<|end|>")).toBe("end of story");
    expect(showToken("\n")).toBe("↵");
  });

  it("shows a lone byte of an emoji as its hex value, not a broken character", () => {
    expect(showToken("\uFFFD", 240)).toBe("0xF0");
    expect(showToken("a", 97)).toBe("a");
    const html = renderToStaticMarkup(<TokenChips tokens={[{ id: 159, text: "\uFFFD" }]} />);
    expect(html).toContain("0x9F");
  });
});

describe("LmLearningView", () => {
  const data: LmLearningStation = {
    kind: "lm_learning",
    weights: 168576,
    settings: { steps: 100, batch: 32, context: 64, peak_lr: 0.003, final_lr: 0.0003, warmup: 10 },
    curve: [
      { step: 50, train_loss: 4 },
      { step: 100, train_loss: 3 },
    ],
    checkpoints: [
      { step: 0, train_loss: 6.9, validation_loss: 6.93, samples: [{ prompt: "Once upon a time", text: " the the" }] },
      { step: 100, train_loss: 3, validation_loss: 3.1, samples: [{ prompt: "Once upon a time", text: ", there was a girl." }] },
    ],
    seconds: 600,
    tokens_seen: 204800,
    training_tokens: 100000,
    uniform_loss: 6.9315,
    final_validation_loss: 3.1,
  };

  it("compares the loss to guessing evenly and shows the last checkpoint's writing", () => {
    const html = renderToStaticMarkup(<LmLearningView data={data} narration={null} />);
    expect(html).toContain("6.93");
    expect(html).toContain(", there was a girl.");
    expect(html).toContain("2.0 passes");
  });
});

describe("stageLabel", () => {
  it("numbers each merge, and says how many led to a long word's final tokens", () => {
    expect([0, 1, 2].map((s) => stageLabel(s, 3, 2))).toEqual(["bytes", "merge 1", "merge 2"]);
    expect([0, 1].map((s) => stageLabel(s, 2, 41))).toEqual(["bytes", "after 41 merges"]);
  });
});
