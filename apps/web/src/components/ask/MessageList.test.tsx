import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Turn } from "@/lib/ask";
import { makeRun } from "@/lib/test-trace";

import { MessageList } from "./MessageList";

const base: Turn = { id: "t1", question: "Why income?", answer: "", status: "waiting", run: null, spans: [], error: null, replay: false };

function render(turns: Turn[], selectedId: string | null = null) {
  return renderToStaticMarkup(<MessageList turns={turns} selectedId={selectedId} onSelect={() => {}} />);
}

describe("MessageList", () => {
  it("shows each question and its answer", () => {
    const html = render([{ ...base, status: "done", answer: "Because **income** leads.", run: makeRun(2100, { id: "run9" }) }]);
    expect(html).toContain("Why income?");
    expect(html).toContain("<strong>income</strong>");
    expect(html).toContain('href="/runs/run9"');
  });

  it("says it is thinking before the first words arrive", () => {
    expect(render([base])).toContain("Thinking");
  });

  it("shows the problem when an answer fails", () => {
    const html = render([{ ...base, status: "error", error: "That's a lot of questions." }]);
    expect(html).toContain("That&#x27;s a lot of questions.");
    expect(html).toContain('role="alert"');
  });

  it("does not link a recorded answer to this server's flow viewer", () => {
    const html = render([{ ...base, status: "done", answer: "Recorded.", replay: true, run: makeRun(100, { id: "rec1" }) }]);
    expect(html).not.toContain("/runs/rec1");
    expect(html).toContain("Recorded answer");
  });

  it("marks which answer's steps are being shown", () => {
    const turns = [
      { ...base, status: "done" as const, answer: "One", run: makeRun(10) },
      { ...base, id: "t2", status: "done" as const, answer: "Two", run: makeRun(10) },
    ];
    const html = render(turns, "t2");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });
});
