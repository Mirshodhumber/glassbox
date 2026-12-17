"use client";

import type { Run, Span } from "@glassbox/api-client";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { SpanDetails } from "@/components/trace/SpanDetails";
import { Waterfall } from "@/components/trace/TraceViewer";
import { advanceReplay, traceAt, traceDurationMs } from "@/lib/replay";

import { FlowGraph } from "./FlowGraph";
import { ReplayBar } from "./ReplayBar";
import { StatusDot } from "./StatusDot";

type View = "flow" | "timeline";
const VIEWS: [View, string][] = [
  ["flow", "Flow"],
  ["timeline", "Timeline"],
];

type Props = {
  run: Run;
  spans: Span[];
  live: boolean;
  /** Start replaying from the beginning as soon as it appears (a finished run only). */
  autoPlay?: boolean;
  /** Told the moment shown, in ms from the run's start, whenever it changes. */
  onElapsedChange?: (ms: number) => void;
};

/**
 * Any run, live or finished, as a flow of steps or a timeline. Finished runs can be replayed on
 * their recorded timing; the selected step is kept in the URL (`?step=`) so it can be shared.
 */
export function TraceExplorer({ run, spans, live, autoPlay = false, onElapsedChange }: Props) {
  const searchParams = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(() => searchParams.get("step"));
  const [view, setView] = useState<View>("flow");
  const [playing, setPlaying] = useState(autoPlay && !live);
  const [speed, setSpeed] = useState(1);
  // null means "at the end": the whole trace. A number is a moment during a replay.
  const [elapsed, setElapsed] = useState<number | null>(autoPlay && !live ? 0 : null);
  const elapsedRef = useRef<number | null>(autoPlay && !live ? 0 : null);
  const onElapsed = useRef(onElapsedChange);
  const detailsRef = useRef<HTMLElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const duration = traceDurationMs(run, spans);

  const seek = (ms: number | null) => {
    const value = ms === null || ms >= duration ? null : Math.max(0, ms);
    elapsedRef.current = value;
    setElapsed(value);
  };

  useEffect(() => {
    if (!playing || live) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const next = advanceReplay(elapsedRef.current ?? 0, now - last, speed);
      last = now;
      if (next >= duration) {
        elapsedRef.current = null;
        setElapsed(null);
        setPlaying(false);
        return;
      }
      elapsedRef.current = next;
      setElapsed(next);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, live, speed, duration]);

  const toggle = () => {
    if (playing) return setPlaying(false);
    if (elapsed === null) seek(0);
    setPlaying(true);
  };

  const select = (id: string | null) => {
    setSelectedId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("step", id);
    else url.searchParams.delete("step");
    window.history.replaceState(window.history.state, "", url);
    // When there's no room beside the steps (under 48rem, see `@3xl` below), the details sit
    // below them: bring them into view.
    const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    if (id && (rootRef.current?.clientWidth ?? 0) < 48 * remPx) {
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => detailsRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" }), 0);
    }
  };

  const at = elapsed ?? duration;
  useEffect(() => {
    onElapsed.current = onElapsedChange;
  }, [onElapsedChange]);
  useEffect(() => {
    onElapsed.current?.(at);
  }, [at]);
  const shown = live ? { run, spans } : traceAt(run, spans, at);
  // A step that doesn't exist (or hasn't started yet in a replay) is simply not shown.
  const selected = shown.spans.find((s) => s.id === selectedId) ?? null;
  const endMs = live ? undefined : Date.parse(run.started_at) + at;

  return (
    <div ref={rootRef} className="@container overflow-hidden rounded-2xl bg-zinc-900/60 ring-1 ring-white/10">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 px-4 py-3 sm:px-5">
        <div role="group" aria-label="View" className="flex gap-1">
          {VIEWS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              onClick={() => setView(value)}
              className={`rounded-lg px-3 py-1 text-xs ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                view === value ? "bg-white/10 text-zinc-100 ring-white/25" : "text-zinc-400 ring-white/10 hover:bg-white/5"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {live ? (
          <p className="flex items-center gap-2 text-xs text-sky-300">
            <StatusDot status="running" className="size-2" />
            Live: steps appear as they run
          </p>
        ) : (
          <ReplayBar
            durationMs={duration}
            elapsedMs={at}
            playing={playing}
            speed={speed}
            onToggle={toggle}
            onSeek={(ms) => {
              setPlaying(false);
              seek(ms);
            }}
            onSpeed={setSpeed}
          />
        )}
      </div>
      {/* Laid out by its own width, not the window's: it sits in narrower columns on some pages. */}
      <div className="grid @3xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 @3xl:max-h-[38rem] @3xl:overflow-y-auto">
          {view === "flow" ? (
            <FlowGraph spans={shown.spans} selectedId={selectedId} onSelect={select} />
          ) : (
            <Waterfall run={shown.run} spans={shown.spans} selectedId={selectedId} onSelect={select} endMs={endMs} />
          )}
        </div>
        <aside ref={detailsRef} aria-live="polite" aria-label="Selected step" className="border-t border-white/5 bg-black/20 @3xl:border-l @3xl:border-t-0">
          <SpanDetails span={selected} runStartedAt={run.started_at} />
        </aside>
      </div>
    </div>
  );
}
