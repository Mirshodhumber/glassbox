"use client";

import type { Run } from "@glassbox/api-client";
import { useInfiniteQuery } from "@tanstack/react-query";
import Link from "next/link";

import { useNow } from "@/hooks/useNow";
import { api } from "@/lib/api";
import { resultSummary } from "@/lib/flow";
import { formatDuration, timeAgo } from "@/lib/format";
import { ApiError, UNREACHABLE } from "@/lib/journeys";

import { paramsLine, runState } from "./RunHeader";
import { StatusDot } from "./StatusDot";

const PAGE = 20;

async function fetchRuns(before: string | null): Promise<Run[]> {
  const result = await api
    .GET("/api/v1/runs", { params: { query: { limit: PAGE, ...(before ? { before } : {}) } } })
    .catch(() => null);
  if (!result) throw new ApiError(UNREACHABLE);
  if (!result.data) throw new ApiError("The runs could not load.");
  return result.data;
}

/** Recent runs, newest first, refreshing while any is still going. */
export function RunsList() {
  const now = useNow(true, 30_000);
  const query = useInfiniteQuery({
    queryKey: ["runs"],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => fetchRuns(pageParam),
    getNextPageParam: (last) => (last.length === PAGE ? (last.at(-1)?.id ?? null) : null),
    refetchInterval: (q) => (q.state.data?.pages.flat().some((r) => r.status === "running") ? 5000 : false),
  });

  if (query.isPending) {
    return (
      <ul aria-busy="true" aria-label="Loading runs" className="space-y-2">
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-16 animate-pulse rounded-xl bg-white/[0.03] ring-1 ring-white/5" />
        ))}
      </ul>
    );
  }
  if (query.isError) {
    return (
      <div className="rounded-2xl bg-zinc-900/60 p-6 ring-1 ring-white/10">
        <p role="alert" className="text-sm text-rose-200">
          {query.error.message}
        </p>
        <button type="button" onClick={() => void query.refetch()} className="mt-3 rounded-lg px-3 py-1.5 text-xs text-zinc-200 ring-1 ring-white/15 hover:bg-white/5">
          Try again
        </button>
      </div>
    );
  }
  const runs = query.data.pages.flat();
  if (!runs.length) {
    return (
      <p className="rounded-2xl bg-zinc-900/60 p-6 text-sm text-zinc-400 ring-1 ring-white/10">
        No runs yet.{" "}
        <Link href="/#live" className="text-violet-300 hover:underline">
          Train the model
        </Link>{" "}
        and it will appear here.
      </p>
    );
  }

  return (
    <div>
      <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-zinc-900/60 ring-1 ring-white/10">
        {runs.map((run) => {
          const state = runState(run, false);
          const outcome = resultSummary(run.result) ?? (run.status === "running" ? "running…" : state.label);
          return (
            <li key={run.id}>
              <Link
                href={`/runs/${run.id}`}
                className="grid gap-1 px-4 py-3 transition-colors hover:bg-white/5 focus-visible:bg-white/5 focus-visible:outline-none sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6 sm:px-5"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <StatusDot status={run.status} className="size-2" />
                    <span className="truncate text-sm text-zinc-100">{run.name}</span>
                    {state.tone !== "ok" && <span className="shrink-0 text-xs text-zinc-500">{state.label.toLowerCase()}</span>}
                  </span>
                  <span className="mt-0.5 block truncate pl-4 text-xs text-zinc-500">{paramsLine(run.params)}</span>
                </span>
                <span className="flex flex-wrap gap-x-4 pl-4 text-xs tabular-nums text-zinc-400 sm:justify-end sm:pl-0">
                  <span className="text-zinc-300">{outcome}</span>
                  <span>{formatDuration(run.duration_ms)}</span>
                  {now > 0 && <time dateTime={run.started_at}>{timeAgo(run.started_at, now)}</time>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {query.hasNextPage && (
        <button
          type="button"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
          className="mt-4 rounded-lg px-3 py-1.5 text-xs text-zinc-200 ring-1 ring-white/15 hover:bg-white/5 disabled:opacity-60"
        >
          {query.isFetchingNextPage ? "Loading…" : "Load older runs"}
        </button>
      )}
    </div>
  );
}
