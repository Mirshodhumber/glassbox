import type { Span } from "@glassbox/api-client";

import { flowSteps, stepSummary } from "@/lib/flow";
import { formatDuration } from "@/lib/format";
import { StepKind } from "@/components/trace/StepKind";

import { StatusDot } from "./StatusDot";

type Props = { spans: Span[]; selectedId: string | null; onSelect: (id: string | null) => void };

const NODE = { running: "bg-now motion-safe:animate-pulse", ok: "bg-edge", error: "bg-look-fill" };

/** The run as a flow: each step in the order it ran, its sub-steps beneath it. Click any to inspect it. */
export function FlowGraph({ spans, selectedId, onSelect }: Props) {
  const steps = flowSteps(spans);
  if (!steps.length) {
    return <p className="px-5 py-10 text-center text-sm text-soft">Waiting for the first step…</p>;
  }
  const toggle = (id: string) => onSelect(id === selectedId ? null : id);

  return (
    <ol aria-label="Steps, in the order they ran" className="space-y-0 px-3 py-4 sm:px-5">
      {steps.map(({ span, children }, i) => {
        const selected = span.id === selectedId;
        const summary = stepSummary(span);
        return (
          <li key={span.id} className="relative pb-3 pl-7 last:pb-0">
            {i < steps.length - 1 && <span aria-hidden className="absolute bottom-0 left-[0.5rem] top-5 w-0.5 bg-side" />}
            <span aria-hidden className={`absolute left-[0.22rem] top-[1.05rem] size-2.5 rounded-full ${NODE[span.status]}`} />
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => toggle(span.id)}
              className="chip w-full"
            >
              <span className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <StepKind type={span.type} />
                  <span className="truncate font-mono text-sm text-ink">{span.name}</span>
                </span>
                <span className="shrink-0 text-xs tabular-nums text-soft">
                  {span.status === "running" ? "running" : span.status === "error" ? "failed" : formatDuration(span.duration_ms)}
                </span>
              </span>
              {summary && <span className="mt-0.5 block text-xs text-soft">{summary}</span>}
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
                        className="chip"
                      >
                        <StatusDot status={child.status} className="mr-1.5 size-2" />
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
