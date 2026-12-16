import type { SpanType } from "@glassbox/api-client";

/** One colour per kind of step, used for badges and timeline bars. */
export const SPAN_STYLE: Record<SpanType, { label: string; bar: string; badge: string }> = {
  data: { label: "data", bar: "bg-cyan-400", badge: "bg-cyan-400/10 text-cyan-300 ring-cyan-400/30" },
  train: { label: "train", bar: "bg-violet-400", badge: "bg-violet-400/10 text-violet-300 ring-violet-400/30" },
  eval: { label: "eval", bar: "bg-amber-400", badge: "bg-amber-400/10 text-amber-300 ring-amber-400/30" },
  predict: { label: "predict", bar: "bg-emerald-400", badge: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/30" },
  retrieval: { label: "retrieval", bar: "bg-sky-400", badge: "bg-sky-400/10 text-sky-300 ring-sky-400/30" },
  llm: { label: "llm", bar: "bg-pink-400", badge: "bg-pink-400/10 text-pink-300 ring-pink-400/30" },
  tool: { label: "tool", bar: "bg-orange-400", badge: "bg-orange-400/10 text-orange-300 ring-orange-400/30" },
};
