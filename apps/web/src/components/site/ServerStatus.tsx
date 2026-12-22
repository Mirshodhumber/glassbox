"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import { SERVER_MESSAGE, serverState, SLOW_MS } from "@/lib/server-status";

async function ping(): Promise<true> {
  const { data } = await api.GET("/api/v1/health");
  if (data?.status !== "ok") throw new Error("The server isn't up yet.");
  return true;
}

/** Wakes the API as soon as anyone arrives, says so while they wait, and reloads what failed meanwhile. */
export function ServerStatus() {
  const client = useQueryClient();
  const [slow, setSlow] = useState(false);
  const [hidden, setHidden] = useState(false);
  const { data, isError } = useQuery({
    queryKey: ["server"],
    queryFn: ping,
    retry: 60,
    retryDelay: 3000,
    refetchInterval: 5 * 60_000, // only while the tab is visible, so it stays awake for a reader
  });
  const answered = data === true;

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (answered) void client.refetchQueries({ predicate: (q) => q.state.status === "error" });
  }, [answered, client]);

  const message = SERVER_MESSAGE[serverState({ answered, failed: isError }, slow)];
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
      {message && !hidden && (
        <p className="pointer-events-auto flex max-w-xl items-start gap-3 rounded-2xl bg-zinc-900 px-4 py-3 text-xs leading-relaxed text-zinc-300 shadow-xl shadow-black/40 ring-1 ring-white/15">
          <span aria-hidden className={`mt-1 size-2 shrink-0 rounded-full ${isError ? "bg-rose-400" : "animate-pulse bg-amber-300"}`} />
          <span>{message}</span>
          <button type="button" onClick={() => setHidden(true)} className="shrink-0 text-zinc-400 hover:text-zinc-100">
            Hide
          </button>
        </p>
      )}
    </div>
  );
}
