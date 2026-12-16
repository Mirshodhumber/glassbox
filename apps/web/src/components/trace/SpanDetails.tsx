import type { Span } from "@glassbox/api-client";

import { formatDuration } from "@/lib/format";
import { SPAN_STYLE } from "@/lib/span-style";

function Block({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wider text-zinc-500">{label}</dt>
      <dd className="mt-1 max-h-48 overflow-auto rounded-lg bg-black/40 p-3 font-mono text-xs leading-relaxed text-zinc-300 ring-1 ring-white/5">
        {value}
      </dd>
    </div>
  );
}

export function SpanDetails({ span }: { span: Span | null }) {
  if (!span) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-zinc-500">
        Click any step to see exactly what went in, what came out, and what it measured.
      </div>
    );
  }
  const style = SPAN_STYLE[span.type];
  const attributes = Object.keys(span.attributes).length ? JSON.stringify(span.attributes, null, 2) : null;
  return (
    <div className="space-y-4 p-5">
      <div>
        <div className="flex items-center gap-2">
          <span className={`rounded-md px-2 py-0.5 text-xs font-medium ring-1 ${style.badge}`}>{style.label}</span>
          <span className="text-xs text-zinc-500">{formatDuration(span.duration_ms)}</span>
        </div>
        <h3 className="mt-2 font-mono text-base text-zinc-100">{span.name}</h3>
      </div>
      <dl className="space-y-4">
        <Block label="Error" value={span.error ?? null} />
        <Block label="Input" value={span.input_preview ?? null} />
        <Block label="Output" value={span.output_preview ?? null} />
        <Block label="Measured" value={attributes} />
      </dl>
    </div>
  );
}
