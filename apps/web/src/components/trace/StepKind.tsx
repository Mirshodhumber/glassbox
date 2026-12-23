import type { SpanType } from "@glassbox/api-client";

import { SPAN_STYLE } from "@/lib/span-style";

/** What kind of step this is: its name beside the colour its bars take in the timeline. */
export function StepKind({ type }: { type: SpanType }) {
  const { label, bar } = SPAN_STYLE[type];
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-soft">
      <span aria-hidden className={`size-3 border border-ink ${bar}`} />
      {label}
    </span>
  );
}
