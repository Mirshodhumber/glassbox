import type { Run, Span } from "@glassbox/api-client";

import { formatLoss } from "./describe";
import { formatCost, formatMoney, formatNumber } from "./format";
import { spanStartMs } from "./trace";

export type FlowStep = { span: Span; children: Span[] };

const count = (n: number) => n.toLocaleString("en-US");
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * One short line about what a step did, from its recorded attributes.
 *
 * The rules are generic (rows, splits, features, epochs, loss, R²), so any pipeline that records
 * those names gets a summary; anything else shows its first number.
 */
export function stepSummary(span: Span): string | null {
  const a = span.attributes;
  if (isNumber(a.removed)) return `−${count(a.removed)} rows`;
  if (isNumber(a.rows)) return `${count(a.rows)} rows`;
  if (isNumber(a.train_rows) && isNumber(a.test_rows)) return `${count(a.train_rows)} train · ${count(a.test_rows)} test`;
  if (isNumber(a.train_images) && isNumber(a.test_images)) {
    return `${count(a.train_images)} train · ${count(a.test_images)} test images`;
  }
  if (Array.isArray(a.layers) && isNumber(a.parameters)) return `${count(a.parameters)} weights`;
  if (a.stuck === true) return "stuck at guessing";
  if (Array.isArray(a.features)) return `${a.features.length} features`;
  if (isNumber(a.epochs_completed)) {
    return a.diverged === true ? `diverged at epoch ${a.epochs_completed}` : `${count(a.epochs_completed)} epochs`;
  }
  if (isNumber(a.epoch) && isNumber(a.train_loss)) {
    const right = isNumber(a.accuracy) ? ` · ${Math.round(a.accuracy * 100)}% right` : "";
    return `loss ${formatLoss(a.train_loss)}${right}`;
  }
  if (isNumber(a.r2)) return `R² ${a.r2.toFixed(2)}`;
  if (isNumber(a.accuracy)) return `${(a.accuracy * 100).toFixed(1)}% right`;
  if (isNumber(a.predicted) && isNumber(a.confidence)) return `reads ${a.predicted} (${Math.round(a.confidence * 100)}%)`;
  if (isNumber(a.chunks)) return `${count(a.chunks)} passage${a.chunks === 1 ? "" : "s"}`;
  if (isNumber(a.input_tokens) && isNumber(a.output_tokens)) return `${count(a.input_tokens)} → ${count(a.output_tokens)} tokens`;
  if (isNumber(a.price)) return formatMoney(a.price);
  // A language model writing: which token it picked, and the chance it gave that token.
  if (typeof a.picked === "string" && isNumber(a.probability)) {
    const chance = a.probability < 0.01 ? "<1%" : `${Math.round(a.probability * 100)}%`;
    return `picked ${JSON.stringify(a.picked)} · ${chance}`;
  }
  if (isNumber(a.multiply_adds)) return `${count(a.multiply_adds)} multiply-adds`;
  const first = Object.entries(a).find(([, v]) => isNumber(v));
  return first ? `${first[0]} ${formatNumber(first[1] as number)}` : null;
}

/** Top-level steps in the order they started, each with its direct children. */
export function flowSteps(spans: Span[]): FlowStep[] {
  const ids = new Set(spans.map((s) => s.id));
  const byStart = (a: Span, b: Span) => spanStartMs(a) - spanStartMs(b);
  return spans
    .filter((s) => !s.parent_id || !ids.has(s.parent_id))
    .sort(byStart)
    .map((span) => ({ span, children: spans.filter((s) => s.parent_id === span.id).sort(byStart) }));
}

const SCORES: [key: string, label: string, format: (v: number) => string][] = [
  ["r2", "R²", (v) => v.toFixed(2)],
  ["mae", "MAE", formatNumber],
  ["rmse", "RMSE", formatNumber],
];

/** One line about how a run ended, from its result: the usual scores, or its first numbers. */
export function resultSummary(result: Run["result"] | undefined): string | null {
  if (!result) return null;
  // An assistant's answer: how many times it asked the model, which tools it ran, what it cost.
  if (typeof result.answer === "string" && isNumber(result.model_calls)) {
    const calls = result.model_calls;
    const tools = Array.isArray(result.tool_calls) ? result.tool_calls.length : 0;
    const parts = [`${calls} model call${calls === 1 ? "" : "s"}`, tools ? `${tools} tool${tools === 1 ? "" : "s"}` : "no tools"];
    if (isNumber(result.cost_usd)) parts.push(formatCost(result.cost_usd));
    return parts.join(" · ");
  }
  // A language model's writing: how many tokens, how long it took, and whether it chose to stop.
  if (typeof result.text === "string" && isNumber(result.tokens) && isNumber(result.compute_ms)) {
    const wrote = `Wrote ${count(result.tokens)} token${result.tokens === 1 ? "" : "s"} in ${Math.round(result.compute_ms)} ms`;
    return result.stopped === "end_of_story" ? `${wrote} · ended the story` : wrote;
  }
  if (result.diverged === true) {
    return isNumber(result.epochs_completed) ? `Diverged at epoch ${result.epochs_completed}` : "Diverged";
  }
  // A classifier: how many it reads correctly, and whether it got stuck guessing.
  if (isNumber(result.accuracy)) {
    const percent = `${(result.accuracy * 100).toFixed(1)}%`;
    return result.stuck === true ? `Stuck at guessing · accuracy ${percent}` : `Accuracy ${percent}`;
  }
  const scores = SCORES.flatMap(([key, label, format]) => {
    const value = result[key];
    return isNumber(value) ? [`${label} ${format(value)}`] : [];
  });
  const parts = scores.length
    ? scores
    : Object.entries(result)
        .filter((entry): entry is [string, number] => isNumber(entry[1]))
        .slice(0, 3)
        .map(([key, value]) => `${key} ${formatNumber(value)}`);
  return parts.length ? parts.join(" · ") : null;
}
