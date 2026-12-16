"use client";

import type { Run, Span } from "@glassbox/api-client";
import { useMemo, useState } from "react";

import { StatusDot } from "@/components/flow/StatusDot";
import { useNow } from "@/hooks/useNow";
import { formatDuration } from "@/lib/format";
import { SPAN_STYLE } from "@/lib/span-style";
import { buildSpanTree, flattenTree, spanEndMs, spanStartMs, timelineBar } from "@/lib/trace";

import { SpanDetails } from "./SpanDetails";

type WaterfallProps = {
  run: Run | null;
  spans: Span[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Where the timeline ends, in epoch ms. Defaults to the run's end, or now while it runs. */
  endMs?: number;
};

/** When a timeline ends: the given moment, the run's end, or now while it is running. */
function useTimelineEnd(run: Run | null, spans: Span[], endMs: number | undefined): number {
  const live = endMs === undefined && run?.status === "running";
  const now = useNow(live);
  if (endMs !== undefined) return endMs;
  if (run?.ended_at) return Date.parse(run.ended_at);
  return Math.max(now, ...spans.map((s) => spanEndMs(s) ?? spanStartMs(s)));
}

/** A waterfall of every step in a run: what ran, inside what, when, and for how long. */
export function Waterfall({ run, spans, selectedId, onSelect, endMs }: WaterfallProps) {
  const rows = useMemo(() => flattenTree(buildSpanTree(spans)), [spans]);
  const runStart = run ? Date.parse(run.started_at) : 0;
  const runEnd = useTimelineEnd(run, spans, endMs);

  return (
    <ol aria-label="Steps in this run" className="py-2">
      {rows.map((span) => {
        const style = SPAN_STYLE[span.type];
        const bar = timelineBar(span, runStart, runEnd);
        const isSelected = span.id === selectedId;
        const duration = span.duration_ms ?? Math.max(0, runEnd - spanStartMs(span));
        return (
          <li key={span.id}>
            <button
              type="button"
              onClick={() => onSelect(isSelected ? null : span.id)}
              aria-pressed={isSelected}
              className={`grid w-full grid-cols-[minmax(0,9rem)_1fr_4rem] items-center gap-3 px-4 py-1.5 text-left text-sm transition-colors hover:bg-white/5 focus-visible:bg-white/5 focus-visible:outline-none sm:grid-cols-[minmax(0,14rem)_1fr_5rem] sm:px-5 ${isSelected ? "bg-white/[0.07]" : ""}`}
            >
              <span className="flex min-w-0 items-center gap-2" style={{ paddingLeft: `${span.depth * 0.9}rem` }}>
                <StatusDot status={span.status} />
                <span className="truncate font-mono text-[13px] text-zinc-200">{span.name}</span>
              </span>
              <span className="relative h-2 rounded-full bg-white/5">
                <span
                  className={`absolute inset-y-0 rounded-full ${style.bar} ${span.status === "running" ? "motion-safe:animate-pulse" : ""}`}
                  style={{ left: `${bar.leftPct}%`, width: `${bar.widthPct}%` }}
                />
              </span>
              <span className="text-right text-xs tabular-nums text-zinc-400">{formatDuration(duration)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** The waterfall with its own header and step details, for following one run on a page. */
export function TraceViewer({ run, spans }: { run: Run | null; spans: Span[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const runStart = run ? Date.parse(run.started_at) : 0;
  const runEnd = useTimelineEnd(run, spans, undefined);
  const selected = spans.find((s) => s.id === selectedId) ?? null;

  return (
    <div className="grid overflow-hidden rounded-2xl bg-zinc-900/60 ring-1 ring-white/10 lg:grid-cols-[1fr_22rem]">
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-4 border-b border-white/5 px-5 py-3 text-xs text-zinc-400">
          <span className="truncate">{run?.name ?? "Waiting for a run…"}</span>
          <span className="flex shrink-0 items-center gap-3">
            <span>{spans.length} steps</span>
            <span className="tabular-nums">{formatDuration(run ? runEnd - runStart : null)}</span>
          </span>
        </div>
        <div className="max-h-[26rem] overflow-y-auto">
          <Waterfall run={run} spans={spans} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
      </div>
      <aside aria-live="polite" className="border-t border-white/5 bg-black/20 lg:border-l lg:border-t-0">
        <SpanDetails span={selected} runStartedAt={run?.started_at} />
      </aside>
    </div>
  );
}
