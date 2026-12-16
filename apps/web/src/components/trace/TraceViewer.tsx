"use client";

import type { Run, Span } from "@glassbox/api-client";
import { useMemo, useState } from "react";

import { useNow } from "@/hooks/useNow";
import { formatDuration } from "@/lib/format";
import { SPAN_STYLE } from "@/lib/span-style";
import { buildSpanTree, flattenTree, spanEndMs, spanStartMs, timelineBar } from "@/lib/trace";

import { SpanDetails } from "./SpanDetails";

type Props = { run: Run | null; spans: Span[] };

/** A waterfall of every step in a run: what ran, inside what, when, and for how long. */
export function TraceViewer({ run, spans }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const live = run?.status === "running";
  const now = useNow(live);

  const rows = useMemo(() => flattenTree(buildSpanTree(spans)), [spans]);
  const runStart = run ? Date.parse(run.started_at) : 0;
  const runEnd = run?.ended_at
    ? Date.parse(run.ended_at)
    : Math.max(now, ...spans.map((s) => spanEndMs(s) ?? spanStartMs(s)));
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
        <ol aria-label="Steps in this run" className="max-h-[26rem] overflow-y-auto py-2">
          {rows.map((span) => {
            const style = SPAN_STYLE[span.type];
            const bar = timelineBar(span, runStart, runEnd);
            const isSelected = span.id === selectedId;
            const duration = span.duration_ms ?? now - spanStartMs(span);
            return (
              <li key={span.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(isSelected ? null : span.id)}
                  aria-pressed={isSelected}
                  className={`grid w-full grid-cols-[minmax(0,11rem)_1fr_4.5rem] items-center gap-3 px-5 py-1.5 text-left text-sm transition-colors hover:bg-white/5 focus-visible:bg-white/5 focus-visible:outline-none sm:grid-cols-[minmax(0,14rem)_1fr_5rem] ${isSelected ? "bg-white/[0.07]" : ""}`}
                >
                  <span className="flex min-w-0 items-center gap-2" style={{ paddingLeft: `${span.depth * 0.9}rem` }}>
                    <StatusDot status={span.status} />
                    <span className="truncate font-mono text-[13px] text-zinc-200">{span.name}</span>
                  </span>
                  <span className="relative h-2 rounded-full bg-white/5">
                    <span
                      className={`absolute inset-y-0 rounded-full ${style.bar} ${span.status === "running" ? "animate-pulse" : ""}`}
                      style={{ left: `${bar.leftPct}%`, width: `${bar.widthPct}%` }}
                    />
                  </span>
                  <span className="text-right text-xs tabular-nums text-zinc-400">{formatDuration(duration)}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <aside aria-live="polite" className="border-t border-white/5 bg-black/20 lg:border-l lg:border-t-0">
        <SpanDetails span={selected} />
      </aside>
    </div>
  );
}

function StatusDot({ status }: { status: Span["status"] }) {
  const colour = { running: "bg-sky-400 animate-pulse", ok: "bg-emerald-400", error: "bg-rose-500" }[status];
  return <span aria-label={status} className={`size-1.5 shrink-0 rounded-full ${colour}`} />;
}
