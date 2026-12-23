/**
 * Each 3D scene in words, computed from the same data the scene draws. This is the scene's text
 * equivalent: shown under it and read by screen readers.
 */
import { formatFeature, formatMoney } from "./format";
import type { DollarModel } from "./scene";

const count = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, word: string) => `${count(n)} ${word}${n === 1 ? "" : "s"}`;

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Pearson correlation, from -1 to 1; 0 when either column doesn't vary. */
export function correlation(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  const meanA = a.reduce((s, v) => s + v, 0) / n;
  const meanB = b.reduce((s, v) => s + v, 0) / n;
  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (let i = 0; i < n; i++) {
    cov += (a[i] - meanA) * (b[i] - meanB);
    varA += (a[i] - meanA) ** 2;
    varB += (b[i] - meanB) ** 2;
  }
  return varA === 0 || varB === 0 ? 0 : cov / Math.sqrt(varA * varB);
}

/** A training loss: three decimals normally, scientific notation once a run blows up. */
export function formatLoss(loss: number): string {
  if (!Number.isFinite(loss)) return "none yet";
  return Math.abs(loss) >= 1000 ? loss.toExponential(1) : loss.toFixed(3);
}

const signed = (value: number, digits = 2) => `${value < 0 ? "−" : ""}${Math.abs(value).toFixed(digits)}`;

export function describeData(points: { value: number }[], total: number): string {
  const values = points.map((p) => p.value);
  return (
    `${count(points.length)} of ${count(total)} neighbourhoods on a map of California, placed by ` +
    `longitude and latitude. Taller and brighter means homes cost more, from ${formatMoney(Math.min(...values))} ` +
    `to ${formatMoney(Math.max(...values))}; half are below ${formatMoney(median(values))}.`
  );
}

export function describeClean(
  points: { removed_by: string | null }[],
  applied: ReadonlySet<string>,
  titles: Record<string, string>,
): string {
  const kept = points.filter((p) => p.removed_by === null).length;
  const byRule = new Map<string, number>();
  for (const p of points) if (p.removed_by) byRule.set(p.removed_by, (byRule.get(p.removed_by) ?? 0) + 1);
  const rules = [...byRule].map(
    ([rule, n]) => `${titles[rule] ?? rule}: ${plural(n, "row")} ${applied.has(rule) ? "removed" : "highlighted"}`,
  );
  return (
    `The same map with ${count(kept)} kept neighbourhoods and ${count(points.length - kept)} removed ones. ` +
    `${rules.join("; ")}.`
  );
}

export function describeFeatures(rows: Record<string, number>[], x: string, z: string, target: string): string {
  const price = rows.map((r) => r[target]);
  const rx = correlation(rows.map((r) => r[x]), price);
  const rz = correlation(rows.map((r) => r[z]), price);
  return (
    `${count(rows.length)} neighbourhoods as points: ${formatFeature(x)} across, ${formatFeature(z)} deep, price upward. ` +
    `How closely each one follows the price, from −1 to 1: ${formatFeature(x)} ${signed(rx)}, ${formatFeature(z)} ${signed(rz)}.`
  );
}

const slope = (coefficient: number, feature: string) =>
  `${coefficient < 0 ? "falls" : "rises"} ${formatMoney(Math.abs(coefficient))} for each +1 of ${formatFeature(feature)}`;

export function describeTrain(args: { epoch: number; total: number; model: DollarModel; x: string; z: string; loss: number }): string {
  const { epoch, total, model, x, z, loss } = args;
  return (
    `Round ${epoch} of ${total}. The flat sheet is every price it would guess. It ${slope(model.coefficients[x] ?? 0, x)} and ` +
    `${slope(model.coefficients[z] ?? 0, z)}, with the other clues at their average. Error so far: ${formatLoss(loss)}.`
  );
}

export function describeEvaluate(rows: { median_house_value: number; predicted: number }[]): string {
  const misses = rows.map((r) => Math.abs(r.predicted - r.median_house_value));
  return (
    `${count(rows.length)} test neighbourhoods, each a stick from its real price to the model's guess. ` +
    `Half of the guesses are within ${formatMoney(median(misses))}; the biggest miss is ${formatMoney(Math.max(...misses))}.`
  );
}

export function describePredict(baseline: number, contributions: Record<string, number>, price: number): string {
  const steps = Object.entries(contributions)
    .sort(([, a], [, b]) => Math.abs(b) - Math.abs(a))
    .map(([f, v]) => `${formatFeature(f)} ${v < 0 ? "takes away" : "adds"} ${formatMoney(Math.abs(v))}`);
  return `The tower starts at ${formatMoney(baseline)}, the average. ${steps.join("; ")}. Predicted price: ${formatMoney(price)}.`;
}
