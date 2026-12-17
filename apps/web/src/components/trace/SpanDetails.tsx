import type { Span } from "@glassbox/api-client";

import { StatusDot } from "@/components/flow/StatusDot";
import { formatDuration } from "@/lib/format";
import { SPAN_STYLE } from "@/lib/span-style";
import { spanStartMs } from "@/lib/trace";

type Value = Span["attributes"][string];

const preBox = "max-h-48 overflow-auto rounded-lg bg-black/40 p-3 font-mono text-xs leading-relaxed text-zinc-300 ring-1 ring-white/5";

function Block({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wider text-zinc-500">{label}</dt>
      <dd className={`mt-1 whitespace-pre-wrap break-words ${preBox}`}>{value}</dd>
    </div>
  );
}

function formatNumberValue(value: number): string {
  if (Number.isInteger(value)) return value.toLocaleString("en-US");
  if (Math.abs(value) >= 1000) return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return Number(value.toPrecision(4)).toString();
}

const isPrimitive = (v: Value): boolean => v === null || ["string", "number", "boolean"].includes(typeof v);

/** A value as one line when it is short, otherwise as formatted JSON. */
function AttributeValue({ value }: { value: Value }) {
  if (typeof value === "number") return <span className="tabular-nums">{formatNumberValue(value)}</span>;
  if (typeof value === "boolean") return <span>{value ? "yes" : "no"}</span>;
  if (value === null) return <span className="text-zinc-500">—</span>;
  if (typeof value === "string") return <span className="break-words">{value}</span>;
  if (Array.isArray(value) && value.length <= 12 && value.every(isPrimitive)) {
    return <span className="break-words">{value.map((v) => (typeof v === "number" ? formatNumberValue(v) : String(v))).join(", ")}</span>;
  }
  return <pre className={`mt-1 ${preBox}`}>{JSON.stringify(value, null, 2)}</pre>;
}

/** What one step did: its timing, what went in, what came out, and what it measured. */
export function SpanDetails({ span, runStartedAt }: { span: Span | null; runStartedAt?: string }) {
  if (!span) {
    return (
      <div className="flex h-full min-h-40 items-center justify-center p-6 text-center text-sm text-zinc-500">
        Click any step to see exactly what went in, what came out, and what it measured.
      </div>
    );
  }
  const style = SPAN_STYLE[span.type];
  const attributes = Object.entries(span.attributes);
  const offset = runStartedAt ? spanStartMs(span) - Date.parse(runStartedAt) : null;
  return (
    <div className="space-y-4 p-5">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
          <span className={`rounded-md px-2 py-0.5 font-medium ring-1 ${style.badge}`}>{style.label}</span>
          <StatusDot status={span.status} className="size-2" />
          <span>{span.status === "running" ? "running" : formatDuration(span.duration_ms)}</span>
          {offset !== null && <span>· started {(offset / 1000).toFixed(2)} s into the run</span>}
        </div>
        <h3 className="mt-2 break-words font-mono text-base text-zinc-100">{span.name}</h3>
      </div>
      <dl className="space-y-4">
        <Block label="Error" value={span.error ?? null} />
        <Block label="Input" value={span.input_preview ?? null} />
        <Block label="Output" value={span.output_preview ?? null} />
        {attributes.length > 0 && (
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-zinc-500">Measured</dt>
            <dd className="mt-1">
              <dl className="divide-y divide-white/5 rounded-lg bg-black/30 text-xs ring-1 ring-white/5">
                {attributes.map(([key, value]) => (
                  <div key={key} className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-3 px-3 py-1.5">
                    <dt className="truncate font-mono text-zinc-500" title={key}>
                      {key}
                    </dt>
                    <dd className="min-w-0 text-zinc-200">
                      <AttributeValue value={value} />
                    </dd>
                  </div>
                ))}
              </dl>
            </dd>
          </div>
        )}
      </dl>
      <details className="text-xs">
        <summary className="cursor-pointer text-zinc-500 hover:text-zinc-300">Raw JSON</summary>
        <pre className={`mt-2 ${preBox}`}>{JSON.stringify(span, null, 2)}</pre>
      </details>
    </div>
  );
}
