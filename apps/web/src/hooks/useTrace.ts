"use client";

import type { Run, Span, Trace } from "@glassbox/api-client";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { ApiError, UNREACHABLE } from "@/lib/journeys";

import { useRunStream } from "./useRunStream";

export class RunNotFoundError extends Error {}

async function fetchTrace(runId: string): Promise<Trace> {
  const result = await api
    .GET("/api/v1/runs/{run_id}/trace", { params: { path: { run_id: runId } } })
    .catch(() => null);
  if (!result) throw new ApiError(UNREACHABLE);
  if (result.data) return result.data;
  if (result.response.status === 404) throw new RunNotFoundError("Run not found.");
  throw new ApiError((result.error as { detail?: string } | undefined)?.detail ?? "The trace could not load.");
}

export type TraceState = {
  run: Run | null;
  spans: Span[];
  /** True while the run is still going and steps are streaming in. */
  live: boolean;
  loading: boolean;
  notFound: boolean;
  error: string | null;
  retry: () => void;
};

/** A run's full trace. If it is still running, follow it live until it ends. */
export function useTrace(runId: string): TraceState {
  const query = useQuery({
    queryKey: ["trace", runId],
    queryFn: () => fetchTrace(runId),
    retry: (failures, error) => !(error instanceof RunNotFoundError) && failures < 2,
    staleTime: Infinity,
  });
  const runningAtLoad = query.data?.run.status === "running";
  const stream = useRunStream(runningAtLoad ? runId : null);
  const source = stream.run ? stream : query.data;
  const run = source?.run ?? null;
  const notFound = query.error instanceof RunNotFoundError;

  return {
    run,
    spans: source?.spans ?? [],
    live: runningAtLoad && run?.status === "running" && stream.status !== "error",
    loading: query.isPending,
    notFound,
    error:
      query.error && !notFound
        ? query.error.message
        : stream.status === "error" && run?.status === "running"
          ? "Lost the live connection to this run. Reload to see where it got to."
          : null,
    retry: () => void query.refetch(),
  };
}
