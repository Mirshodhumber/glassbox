import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { makeSpan } from "@/lib/test-trace";

import { FlowGraph } from "./FlowGraph";

const spans = [
  makeSpan("train", null, 100, null, { type: "train" }),
  makeSpan("load_data", null, 0, 100, { attributes: { rows: 20640 } }),
  makeSpan("epoch 1", "train", 120, 130, { type: "train", attributes: { epoch: 1, train_loss: 0.5 } }),
];

function render(selectedId: string | null) {
  return renderToStaticMarkup(<FlowGraph spans={spans} selectedId={selectedId} onSelect={() => {}} />);
}

describe("FlowGraph", () => {
  it("draws every top-level step in the order it ran, with its summary", () => {
    const html = render(null);
    expect(html).toContain("20,640 rows");
    expect(html.indexOf("load_data")).toBeLessThan(html.indexOf(">train<"));
  });

  it("marks a step that is still running", () => {
    expect(render(null)).toMatch(/train[\s\S]*running/);
  });

  it("makes children buttons too, and marks only the selected one pressed", () => {
    const html = render("epoch 1");
    const pressed = [...html.matchAll(/<button[^>]*aria-pressed="true"[^>]*>([\s\S]*?)<\/button>/g)];
    expect(pressed).toHaveLength(1);
    expect(pressed[0][1]).toContain("epoch 1");
    expect(html.match(/<button/g)).toHaveLength(3);
  });

  it("says it is waiting when there are no steps yet", () => {
    expect(renderToStaticMarkup(<FlowGraph spans={[]} selectedId={null} onSelect={() => {}} />)).toContain("Waiting for the first step");
  });
});
