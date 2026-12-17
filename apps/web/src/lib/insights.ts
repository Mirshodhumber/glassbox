import type { Span } from "@glassbox/api-client";

/** One point on a loss curve. ``at`` is the epoch, or the batch for runs that check in within an epoch. */
export type LossPoint = { at: number; loss: number; val?: number };
export type Contribution = { feature: string; value: number };
export type PredictionInsight = { price: number; baseline: number; contributions: Contribution[] };

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** The training curve: one point per recorded epoch span, with validation loss when present. */
export function lossCurve(spans: Span[]): LossPoint[] {
  return spans
    .flatMap(({ attributes: { epoch, step, train_loss: loss, val_loss: val } }) => {
      if (!isNumber(epoch) || !isNumber(loss)) return [];
      const at = isNumber(step) ? step : epoch;
      return [isNumber(val) ? { at, loss, val } : { at, loss }];
    })
    .sort((a, b) => a.at - b.at);
}

/** Why the example house got its price: the baseline plus each feature's push up or down. */
export function predictionInsight(spans: Span[]): PredictionInsight | null {
  const step = spans.find((s) => s.name === "predict_example" && s.status === "ok");
  if (!step?.output_preview) return null;
  const { baseline, contributions } = step.attributes;
  let price: unknown;
  try {
    price = (JSON.parse(step.output_preview) as { price?: unknown }).price;
  } catch {
    return null;
  }
  if (!isNumber(price) || !isNumber(baseline) || typeof contributions !== "object" || contributions === null) {
    return null;
  }
  const items = Object.entries(contributions)
    .filter((entry): entry is [string, number] => isNumber(entry[1]))
    .map(([feature, value]) => ({ feature, value }))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  return { price, baseline, contributions: items };
}
