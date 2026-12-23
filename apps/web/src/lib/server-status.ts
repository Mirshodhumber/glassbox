export type ServerState = "checking" | "waking" | "ready" | "down";

/** A reply slower than this means the free server was asleep. */
export const SLOW_MS = 2500;

export function serverState(query: { answered: boolean; failed: boolean }, slow: boolean): ServerState {
  if (query.answered) return "ready";
  if (query.failed) return "down";
  return slow ? "waking" : "checking";
}

export const SERVER_MESSAGE: Record<ServerState, string | null> = {
  checking: null,
  ready: null,
  waking: "The live server is waking up, which can take a minute or two. The lessons work now; live training will start once it's up.",
  down: "The live server isn't answering, so live training is off for now. The lessons still work.",
};
