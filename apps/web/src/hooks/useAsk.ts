"use client";

import type { TraceEvent } from "@glassbox/api-client";
import { useCallback, useEffect, useReducer, useRef } from "react";

import { api, CHAT_URL } from "@/lib/api";
import { askReducer, type ChatMessage } from "@/lib/ask";
import { readSse } from "@/lib/sse";

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

/** The API's problem details, said in a sentence (with when to try again, if it said). */
async function problemMessage(response: Response): Promise<string> {
  let detail = "";
  try {
    const body = (await response.json()) as { detail?: unknown; title?: unknown };
    detail = typeof body.detail === "string" ? body.detail : typeof body.title === "string" ? body.title : "";
  } catch {
    // Not JSON: fall back to the status below.
  }
  if (response.status === 422) return "That question couldn't be sent. Keep it under 500 characters and try again.";
  const seconds = Number(response.headers.get("retry-after"));
  const wait = Number.isFinite(seconds) && seconds > 0 ? ` (Try again in ${seconds >= 60 ? `${Math.ceil(seconds / 60)} min` : `${seconds} s`}.)` : "";
  return `${detail || `The assistant answered with an error (${response.status}).`}${wait}`;
}

/**
 * The conversation with the assistant. `ask` streams a live answer and its trace; `replay` loads a
 * recorded one. `onSettled` runs when either finishes, to refresh what the server says it can do.
 */
export function useAsk(onSettled?: () => void) {
  const [turns, dispatch] = useReducer(askReducer, []);
  const controllers = useRef(new Set<AbortController>());
  const settled = useRef(onSettled);
  useEffect(() => {
    settled.current = onSettled;
  }, [onSettled]);

  // Leaving the page stops reading; the server still finishes and records the answer.
  useEffect(() => {
    const open = controllers.current;
    return () => open.forEach((c) => c.abort());
  }, []);

  const ask = useCallback(async (question: string, history: ChatMessage[]) => {
    const id = newId();
    dispatch({ type: "ask", id, question });
    const controller = new AbortController();
    controllers.current.add(controller);
    try {
      const response = await fetch(CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ question, history }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        dispatch({ type: "fail", id, error: await problemMessage(response) });
        return;
      }
      let ended = false;
      await readSse(response.body, (message) => {
        const event = JSON.parse(message.data) as TraceEvent;
        if (event.type === "run.ended") ended = true;
        dispatch({ type: "event", id, event });
      });
      if (!ended) {
        dispatch({ type: "fail", id, error: "The connection closed before the answer finished. It is still recorded: look for it in Runs in a moment." });
      }
    } catch {
      if (!controller.signal.aborted) {
        dispatch({ type: "fail", id, error: "Couldn't reach the assistant. Check your connection and try again." });
      }
    } finally {
      controllers.current.delete(controller);
      settled.current?.();
    }
  }, []);

  const replay = useCallback(async (slug: string, question: string) => {
    const id = newId();
    dispatch({ type: "replay", id, question });
    try {
      const { data } = await api.GET("/api/v1/assistant/showcase/{slug}", { params: { path: { slug } } });
      if (data) dispatch({ type: "loaded", id, trace: data });
      else dispatch({ type: "fail", id, error: "That recorded answer isn't available any more." });
    } catch {
      dispatch({ type: "fail", id, error: "Couldn't load that recorded answer. Check your connection and try again." });
    }
  }, []);

  return { turns, ask, replay };
}
