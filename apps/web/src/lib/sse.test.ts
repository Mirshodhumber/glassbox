import { describe, expect, it } from "vitest";

import { createSseParser, type SseMessage } from "./sse";

function parse(...chunks: string[]): SseMessage[] {
  const messages: SseMessage[] = [];
  const parser = createSseParser((m) => messages.push(m));
  for (const chunk of chunks) parser.push(chunk);
  parser.end();
  return messages;
}

describe("createSseParser", () => {
  it("reads named events and their data", () => {
    expect(parse('event: run.started\ndata: {"a":1}\n\n')).toEqual([{ event: "run.started", data: '{"a":1}' }]);
  });

  it("joins events split across chunks at any point", () => {
    const body = 'event: answer.delta\ndata: {"text":"Hi"}\n\nevent: run.ended\ndata: {}\n\n';
    for (let cut = 1; cut < body.length; cut++) {
      expect(parse(body.slice(0, cut), body.slice(cut))).toEqual([
        { event: "answer.delta", data: '{"text":"Hi"}' },
        { event: "run.ended", data: "{}" },
      ]);
    }
  });

  it("joins multi-line data with newlines and accepts CRLF", () => {
    expect(parse("data: one\r\ndata: two\r\n\r\n")).toEqual([{ event: "message", data: "one\ntwo" }]);
    expect(parse("data: one\r", "\ndata: two\r\n\r\n")).toEqual([{ event: "message", data: "one\ntwo" }]);
  });

  it("ignores comments, unknown fields and events without data", () => {
    expect(parse(": keep-alive\n\nid: 7\nretry: 10\nevent: x\n\ndata:y\n\n")).toEqual([{ event: "message", data: "y" }]);
  });

  it("drops an event the stream ends in the middle of", () => {
    expect(parse("data: complete\n\ndata: cut off")).toEqual([{ event: "message", data: "complete" }]);
  });
});
