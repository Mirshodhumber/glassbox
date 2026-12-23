import type { SpanType } from "@glassbox/api-client";

/** The name and bar colour of each kind of step. The name is always shown, so colour is only a help. */
export const SPAN_STYLE: Record<SpanType, { label: string; bar: string }> = {
  data: { label: "data", bar: "bg-side" },
  train: { label: "train", bar: "bg-edge" },
  eval: { label: "eval", bar: "bg-ink" },
  predict: { label: "predict", bar: "bg-now" },
  retrieval: { label: "retrieval", bar: "bg-look-fill" },
  llm: { label: "llm", bar: "bg-edge" },
  tool: { label: "tool", bar: "bg-soft" },
};
