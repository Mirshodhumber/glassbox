import type { TraceEvent } from "@glassbox/api-client";
import { describe, expect, it } from "vitest";

import { answerAt, askReducer, historyFor, modelLabel, type Turn } from "./ask";
import { makeRun, makeSpan } from "./test-trace";

const event = (e: Partial<TraceEvent> & Pick<TraceEvent, "type">): TraceEvent => ({ run_id: "r1", ...e }) as TraceEvent;

function asked(question = "Why?"): Turn[] {
  return askReducer([], { type: "ask", id: "t1", question });
}

describe("askReducer", () => {
  it("starts a turn waiting for its answer", () => {
    expect(asked()).toEqual([
      { id: "t1", question: "Why?", answer: "", status: "waiting", run: null, spans: [], error: null, replay: false },
    ]);
  });

  it("streams the answer's text and steps into the turn", () => {
    let turns = asked();
    turns = askReducer(turns, { type: "event", id: "t1", event: event({ type: "run.started", run: makeRun(null) }) });
    turns = askReducer(turns, { type: "event", id: "t1", event: event({ type: "span.started", span: makeSpan("a", null, 0, null) }) });
    turns = askReducer(turns, { type: "event", id: "t1", event: event({ type: "answer.delta", text: "Income " }) });
    turns = askReducer(turns, { type: "event", id: "t1", event: event({ type: "answer.delta", text: "leads." }) });
    turns = askReducer(turns, { type: "event", id: "t1", event: event({ type: "span.ended", span: makeSpan("a", null, 0, 50) }) });
    expect(turns[0]).toMatchObject({ answer: "Income leads.", status: "streaming" });
    expect(turns[0].spans).toHaveLength(1);
    expect(turns[0].spans[0].ended_at).not.toBeNull();

    turns = askReducer(turns, { type: "event", id: "t1", event: event({ type: "run.ended", run: makeRun(100, { status: "ok" }) }) });
    expect(turns[0].status).toBe("done");
  });

  it("marks a run that ended in error, and keeps a finished turn from failing later", () => {
    const failed = askReducer(asked(), {
      type: "event",
      id: "t1",
      event: event({ type: "run.ended", run: makeRun(100, { status: "error", error: "RuntimeError: boom" }) }),
    });
    expect(failed[0]).toMatchObject({ status: "error" });
    expect(failed[0].error).toContain("boom");

    const done = askReducer(asked(), { type: "event", id: "t1", event: event({ type: "run.ended", run: makeRun(100) }) });
    expect(askReducer(done, { type: "fail", id: "t1", error: "late" })[0].status).toBe("done");
  });

  it("only touches the turn it is about", () => {
    let turns = askReducer(asked(), { type: "ask", id: "t2", question: "And?" });
    turns = askReducer(turns, { type: "fail", id: "t2", error: "Too many questions" });
    expect(turns.map((t) => t.status)).toEqual(["waiting", "error"]);
  });

  it("loads a recorded answer whole", () => {
    const run = makeRun(100, { result: { answer: "Recorded." } });
    let turns = askReducer([], { type: "replay", id: "t1", question: "Q" });
    expect(turns[0]).toMatchObject({ replay: true, status: "waiting" });
    turns = askReducer(turns, { type: "loaded", id: "t1", trace: { run, spans: [makeSpan("a", null, 0, 10)] } });
    expect(turns[0]).toMatchObject({ answer: "Recorded.", status: "done", run });
  });
});

describe("historyFor", () => {
  const turn = (id: string, extra: Partial<Turn>): Turn => ({
    id, question: `q${id}`, answer: `a${id}`, status: "done", run: null, spans: [], error: null, replay: false, ...extra,
  });

  it("sends the last three finished turns as alternating messages", () => {
    const turns = ["1", "2", "3", "4"].map((id) => turn(id, {}));
    expect(historyFor(turns)).toEqual([
      { role: "user", content: "q2" }, { role: "assistant", content: "a2" },
      { role: "user", content: "q3" }, { role: "assistant", content: "a3" },
      { role: "user", content: "q4" }, { role: "assistant", content: "a4" },
    ]);
  });

  it("leaves out turns that failed, are still going, or have no answer", () => {
    const turns = [turn("1", { status: "error" }), turn("2", { status: "streaming" }), turn("3", { answer: "" }), turn("4", {})];
    expect(historyFor(turns)).toEqual([{ role: "user", content: "q4" }, { role: "assistant", content: "a4" }]);
  });

  it("trims very long answers to what the API accepts", () => {
    expect(historyFor([turn("1", { answer: "x".repeat(5000) })])[1].content).toHaveLength(4000);
  });
});

describe("answerAt", () => {
  // An answer written during two model calls (0–100 ms and 300–400 ms), with a tool run between.
  const run = makeRun(400, { result: { answer: "abcdefghij" } });
  const spans = [
    makeSpan("llm_call 1", null, 0, 100, { type: "llm" }),
    makeSpan("tool: x", null, 100, 300, { type: "tool" }),
    makeSpan("llm_call 2", null, 300, 400, { type: "llm" }),
  ];

  it("writes the answer only while the model is writing", () => {
    expect(answerAt({ run, spans }, 0)).toBe("");
    expect(answerAt({ run, spans }, 50)).toBe("abc");
    expect(answerAt({ run, spans }, 200)).toBe("abcde");
    expect(answerAt({ run, spans }, 350)).toBe("abcdefgh");
    expect(answerAt({ run, spans }, 400)).toBe("abcdefghij");
    expect(answerAt({ run, spans }, 9999)).toBe("abcdefghij");
  });

  it("copes with a trace without model calls or answer", () => {
    expect(answerAt({ run, spans: [] }, 399)).toBe("");
    expect(answerAt({ run, spans: [] }, 400)).toBe("abcdefghij");
    expect(answerAt({ run: makeRun(400), spans }, 400)).toBe("");
  });
});

describe("modelLabel", () => {
  it("names models the way people say them", () => {
    expect(modelLabel("claude-sonnet-5-5")).toBe("Claude Sonnet 5.5");
    expect(modelLabel("claude-opus-5-5")).toBe("Claude Opus 5.5");
    expect(modelLabel("claude-sonnet-5")).toBe("Claude Sonnet 5");
    expect(modelLabel("something-else")).toBe("something-else");
  });
});
