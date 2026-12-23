"use client";

import type { Run } from "@glassbox/api-client";
import Link from "next/link";

import { useNow } from "@/hooks/useNow";
import { resultSummary } from "@/lib/flow";
import { formatDuration, timeAgo } from "@/lib/format";

const PILL = {
  live: "bg-now",
  ok: "bg-tile",
  warn: "bg-tile text-look",
  error: "bg-tile text-look",
};

export function runState(run: Run, live: boolean): { label: string; tone: keyof typeof PILL } {
  if (live || run.status === "running") return { label: "Live", tone: "live" };
  if (run.status === "error") return { label: run.error?.startsWith("Interrupted") ? "Interrupted" : "Failed", tone: "error" };
  if (run.result?.diverged === true) return { label: "Diverged", tone: "warn" };
  if (run.result?.stuck === true) return { label: "Stuck", tone: "warn" };
  return { label: "Finished", tone: "ok" };
}

export function paramsLine(params: Run["params"]): string {
  return Object.entries(params)
    .map(([key, value]) => `${key.replaceAll("_", " ")} ${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
    .join(" · ");
}

/** A run's name, state, parameters and outcome. */
export function RunHeader({ run, live }: { run: Run; live: boolean }) {
  const now = useNow(true, 30_000);
  const state = runState(run, live);
  const summary = resultSummary(run.result);
  const when = timeAgo(run.started_at, now);
  return (
    <header>
      <p className="text-sm text-ink">
        <Link href="/runs" className="hover:underline">
          Runs
        </Link>{" "}
        · <span className="font-mono">{run.id.slice(0, 8)}</span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl sm:text-3xl">{run.name}</h1>
        <span className={`rounded px-2.5 py-0.5 text-xs font-semibold ${PILL[state.tone]}`}>{state.label}</span>
      </div>
      <p className="mt-2 text-sm text-soft">{paramsLine(run.params)}</p>
      <p className="mt-1 text-sm text-soft">
        {when && (
          <>
            Started <time dateTime={run.started_at} title={new Date(run.started_at).toUTCString()}>{when}</time> ·{" "}
          </>
        )}
        {run.span_count} steps
        {run.duration_ms !== null && run.duration_ms !== undefined && ` · ${formatDuration(run.duration_ms)}`}
        {summary && <span className="text-ink"> · {summary}</span>}
      </p>
      {run.error && (
        <p role="alert" className="mt-3 border-2 border-look bg-tile px-3 py-2 text-sm">
          {run.error}
        </p>
      )}
    </header>
  );
}
