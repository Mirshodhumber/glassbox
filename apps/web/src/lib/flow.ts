import type { Span } from "@glassbox/api-client";

import { formatLoss } from "./describe";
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
  if (Array.isArray(a.features)) return `${a.features.length} features`;
  if (isNumber(a.epochs_completed)) {
    return a.diverged === true ? `diverged at epoch ${a.epochs_completed}` : `${count(a.epochs_completed)} epochs`;
  }
  if (isNumber(a.epoch) && isNumber(a.train_loss)) return `loss ${formatLoss(a.train_loss)}`;
  if (isNumber(a.r2)) return `R² ${a.r2.toFixed(2)}`;
  const first = Object.entries(a).find(([, v]) => isNumber(v));
  return first ? `${first[0]} ${count(first[1] as number)}` : null;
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
