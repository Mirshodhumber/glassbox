"use client";

import type { Run, Span, TraceEvent } from "@glassbox/api-client";
import { useEffect, useReducer } from "react";

import { runEventsUrl } from "@/lib/api";
import { upsertSpan } from "@/lib/trace";

export type StreamStatus = "idle" | "streaming" | "done" | "error";
type State = { run: Run | null; spans: Span[]; status: StreamStatus };
type Action = { type: "reset" } | { type: "event"; event: TraceEvent } | { type: "error" };

const initial: State = { run: null, spans: [], status: "idle" };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "reset":
      return { ...initial, status: "streaming" };
    case "error":
      return state.status === "done" ? state : { ...state, status: "error" };
    case "event": {
      const { event } = action;
      const spans = event.span ? upsertSpan(state.spans, event.span) : state.spans;
      const run = event.run ?? state.run;
      return { run, spans, status: event.type === "run.ended" ? "done" : state.status };
    }
  }
}

const EVENT_TYPES: TraceEvent["type"][] = ["run.started", "span.started", "span.ended", "run.ended"];

/** Follow a run live over Server-Sent Events. Late joiners get the full trace replayed first. */
export function useRunStream(runId: string | null): State {
  const [state, dispatch] = useReducer(reducer, initial);

  useEffect(() => {
    if (!runId) return;
    dispatch({ type: "reset" });
    const source = new EventSource(runEventsUrl(runId));
    const onEvent = (message: MessageEvent<string>) => {
      const event = JSON.parse(message.data) as TraceEvent;
      dispatch({ type: "event", event });
      if (event.type === "run.ended") source.close();
    };
    for (const type of EVENT_TYPES) source.addEventListener(type, onEvent);
    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED || source.readyState === EventSource.CONNECTING) {
        source.close();
        dispatch({ type: "error" });
      }
    };
    return () => source.close();
  }, [runId]);

  return runId ? state : initial;
}
