"use client";

import Link from "next/link";

import { useTrace } from "@/hooks/useTrace";
import { API_URL } from "@/lib/api";

import { RunHeader } from "./RunHeader";
import { RunMetrics } from "./RunMetrics";
import { TraceExplorer } from "./TraceExplorer";

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-zinc-900/60 p-8 text-center ring-1 ring-white/10">
      <h1 className="text-lg font-semibold text-zinc-100">{title}</h1>
      <div className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-zinc-400">{children}</div>
    </div>
  );
}

/** One run: who it was, how it went, and every step it took, live or replayed. */
export function RunView({ runId }: { runId: string }) {
  const trace = useTrace(runId);

  if (trace.notFound) {
    return (
      <Message title="This run isn't here">
        <p>It may never have existed, or it was cleared: Glassbox keeps the most recent 200 runs.</p>
        <p className="mt-4">
          <Link href="/runs" className="text-violet-300 hover:underline">
            See the runs it has
          </Link>
        </p>
      </Message>
    );
  }
  if (trace.loading) {
    return (
      <div aria-busy="true" aria-label="Loading the run" className="space-y-4">
        <div className="h-8 w-2/3 animate-pulse rounded-lg bg-white/5" />
        <div className="h-96 animate-pulse rounded-2xl bg-white/[0.03] ring-1 ring-white/5" />
      </div>
    );
  }
  if (!trace.run) {
    return (
      <Message title="Couldn't load this run">
        <p role="alert">{trace.error}</p>
        <button type="button" onClick={trace.retry} className="mt-4 rounded-lg px-3 py-1.5 text-xs text-zinc-200 ring-1 ring-white/15 hover:bg-white/5">
          Try again
        </button>
      </Message>
    );
  }

  const traceUrl = `${API_URL}/api/v1/runs/${encodeURIComponent(runId)}/trace`;
  return (
    <>
      <RunHeader run={trace.run} live={trace.live} />
      {trace.error && (
        <p role="alert" className="mt-4 text-sm text-amber-200">
          {trace.error}
        </p>
      )}
      <div className="mt-8">
        <TraceExplorer run={trace.run} spans={trace.spans} live={trace.live} />
      </div>
      <RunMetrics run={trace.run} spans={trace.spans} live={trace.live} />
      <p className="mt-6 text-xs leading-relaxed text-zinc-500">
        Everything on this page is drawn from the run&apos;s stored trace. See it as the API serves it:{" "}
        <a href={traceUrl} className="text-zinc-300 underline-offset-2 hover:underline">
          raw trace (JSON)
        </a>{" "}
        ·{" "}
        <a href={`${API_URL}/docs`} className="text-zinc-300 underline-offset-2 hover:underline">
          API docs
        </a>
      </p>
    </>
  );
}
