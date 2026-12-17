import type { Run, Span, Trace, TraceEvent } from "@glassbox/api-client";

import { traceDurationMs } from "./replay";
import { spanEndMs, spanStartMs, upsertSpan } from "./trace";

export type TurnStatus = "waiting" | "streaming" | "done" | "error";

/** One question and its answer, with the trace of how the answer was made. */
export type Turn = {
  id: string;
  question: string;
  answer: string;
  status: TurnStatus;
  run: Run | null;
  spans: Span[];
  error: string | null;
  /** A recorded answer played back, not one generated now. */
  replay: boolean;
};

export type AskAction =
  | { type: "ask"; id: string; question: string }
  | { type: "replay"; id: string; question: string }
  | { type: "event"; id: string; event: TraceEvent }
  | { type: "loaded"; id: string; trace: Trace }
  | { type: "fail"; id: string; error: string };

const newTurn = (id: string, question: string, replay: boolean): Turn => ({
  id, question, answer: "", status: "waiting", run: null, spans: [], error: null, replay,
});

function onEvent(turn: Turn, event: TraceEvent): Turn {
  switch (event.type) {
    case "answer.delta":
      return { ...turn, answer: turn.answer + (event.text ?? ""), status: "streaming" };
    case "run.ended": {
      const run = event.run ?? turn.run;
      const failed = run?.status === "error";
      return {
        ...turn,
        run,
        status: failed ? "error" : "done",
        error: failed ? `Something went wrong while answering (${run?.error ?? "unknown error"}).` : null,
      };
    }
    default:
      return {
        ...turn,
        run: event.run ?? turn.run,
        spans: event.span ? upsertSpan(turn.spans, event.span) : turn.spans,
      };
  }
}

export function askReducer(turns: Turn[], action: AskAction): Turn[] {
  if (action.type === "ask" || action.type === "replay") {
    return [...turns, newTurn(action.id, action.question, action.type === "replay")];
  }
  return turns.map((turn) => {
    if (turn.id !== action.id) return turn;
    switch (action.type) {
      case "event":
        return onEvent(turn, action.event);
      case "loaded": {
        const answer = action.trace.run.result?.answer;
        return {
          ...turn,
          run: action.trace.run,
          spans: action.trace.spans,
          answer: typeof answer === "string" ? answer : "",
          status: "done",
        };
      }
      case "fail":
        return turn.status === "done" ? turn : { ...turn, status: "error", error: action.error };
    }
  });
}

export type ChatMessage = { role: "user" | "assistant"; content: string };

export const HISTORY_TURNS = 3;
const MAX_TURN_CHARS = 4000;

/** The conversation so far, as the API takes it: the last few finished answers, oldest first. */
export function historyFor(turns: Turn[]): ChatMessage[] {
  return turns
    .filter((t) => t.status === "done" && t.answer.trim() !== "")
    .slice(-HISTORY_TURNS)
    .flatMap((t): ChatMessage[] => [
      { role: "user", content: t.question.slice(0, MAX_TURN_CHARS) },
      { role: "assistant", content: t.answer.slice(0, MAX_TURN_CHARS) },
    ]);
}

/**
 * A recorded answer's text as it stood `elapsedMs` into its replay. The words appear while a model
 * call is running and pause while tools run, in proportion to the recorded time of each call.
 */
export function answerAt(trace: Trace, elapsedMs: number): string {
  const answer = trace.run.result?.answer;
  if (typeof answer !== "string" || !answer) return "";
  const t0 = Date.parse(trace.run.started_at);
  const calls = trace.spans
    .filter((s) => s.type === "llm" && spanEndMs(s) !== null)
    .map((s) => ({ start: spanStartMs(s) - t0, end: (spanEndMs(s) as number) - t0 }));
  const total = calls.reduce((sum, c) => sum + (c.end - c.start), 0);
  if (total <= 0) return elapsedMs >= traceDurationMs(trace.run, trace.spans) ? answer : "";
  const written = calls.reduce((sum, c) => sum + Math.min(Math.max(elapsedMs - c.start, 0), c.end - c.start), 0);
  return answer.slice(0, Math.round((answer.length * written) / total));
}

/** "claude-sonnet-5-5" → "Claude Sonnet 5.5". Anything else is shown as it is. */
export function modelLabel(id: string): string {
  const match = /^claude-([a-z]+)-(\d+)(?:-(\d+))?$/.exec(id);
  if (!match) return id;
  const [, family, major, minor] = match;
  return `Claude ${family[0].toUpperCase()}${family.slice(1)} ${major}${minor ? `.${minor}` : ""}`;
}
