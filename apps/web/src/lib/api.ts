import { createGlassboxClient } from "@glassbox/api-client";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

export const api = createGlassboxClient(API_URL);

export function runEventsUrl(runId: string): string {
  return `${API_URL}/api/v1/runs/${encodeURIComponent(runId)}/events`;
}

/** Asking a question: a POST that answers with a stream of trace events (see `lib/sse.ts`). */
export const CHAT_URL = `${API_URL}/api/v1/chat`;
