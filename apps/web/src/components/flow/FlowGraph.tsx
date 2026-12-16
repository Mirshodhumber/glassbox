import type { Span } from "@glassbox/api-client";

import { flowSteps, stepSummary } from "@/lib/flow";
import { formatDuration } from "@/lib/format";
import { SPAN_STYLE } from "@/lib/span-style";

import { StatusDot } from "./StatusDot";

type Props = { spans: Span[]; selectedId: string | null; onSelect: (id: string | null) => void };

const NODE = { running: "bg-sky-400 ring-sky-400/30 motion-safe:animate-pulse", ok: "bg-emerald-400 ring-emerald-400/20", error: "bg-rose-500 ring-rose-500/30" };

/** The run as a flow: each step in the order it ran, its sub-steps beneath it. Click any to inspect it. */
export function FlowGraph({ spans, selectedId, onSelect }: Props) {
  const steps = flowSteps(spans);
  if (!steps.length) {
    return <p className="px-5 py-10 text-center text-sm text-zinc-500">Waiting for the first step…</p>;
  }
  const toggle = (id: string) => onSelect(id === selectedId ? null : id);

  return (
    <ol aria-label="Steps, in the order they ran" className="space-y-0 px-3 py-4 sm:px-5">
      {steps.map(({ span, children }, i) => {
        const style = SPAN_STYLE[span.type];
        const selected = span.id === selectedId;
        const summary = stepSummary(span);
        return (
          <li key={span.id} className="relative pb-3 pl-7 last:pb-0">
            {i < steps.length - 1 && <span aria-hidden className="absolute bottom-0 left-[0.5rem] top-5 w-px bg-white/10" />}
            <span aria-hidden className={`absolute left-[0.22rem] top-[1.05rem] size-2.5 rounded-full ring-4 ${NODE[span.status]}`} />
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => toggle(span.id)}
              className={`w-full rounded-xl px-4 py-2.5 text-left ring-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                selected ? "bg-white/[0.08] ring-white/25" : "bg-white/[0.02] ring-white/10 hover:bg-white/[0.05]"
              }`}
            >
              <span className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium ring-1 ${style.badge}`}>{style.label}</span>
                  <span className="truncate font-mono text-sm text-zinc-100">{span.name}</span>
                </span>
                <span className="shrink-0 text-xs tabular-nums text-zinc-500">
                  {span.status === "running" ? "running" : span.status === "error" ? "failed" : formatDuration(span.duration_ms)}
                </span>
              </span>
              {summary && <span className="mt-0.5 block text-xs text-zinc-400">{summary}</span>}
            </button>
            {children.length > 0 && (
              <ul aria-label={`Inside ${span.name}`} className="mt-1.5 flex flex-wrap gap-1.5 pl-3">
                {children.map((child) => {
                  const childSelected = child.id === selectedId;
                  return (
                    <li key={child.id}>
                      <button
                        type="button"
                        aria-pressed={childSelected}
                        title={stepSummary(child) ?? undefined}
                        onClick={() => toggle(child.id)}
                        className={`flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-[11px] ring-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                          childSelected ? "bg-white/10 text-zinc-100 ring-white/25" : "text-zinc-400 ring-white/10 hover:bg-white/5 hover:text-zinc-200"
                        }`}
                      >
                        <StatusDot status={child.status} className="size-1" />
                        {child.name}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
