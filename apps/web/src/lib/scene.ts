/** Pure helpers for the 3D scenes, kept free of three.js so they are unit-tested and cheap to import. */
import type { Span } from "@glassbox/api-client";

export type Range = [number, number];

/**
 * A linear map from ``domain`` onto ``range`` that always lands inside the range and always returns
 * a finite number, so a runaway value (a diverging model, say) can't break the scene.
 */
export function clampedScale([d0, d1]: Range, [r0, r1]: Range): (value: number) => number {
  const low = Math.min(r0, r1);
  const high = Math.max(r0, r1);
  return (value) => {
    if (Number.isNaN(value)) return r0;
    if (d0 === d1) return (r0 + r1) / 2;
    const mapped = r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
    return Math.min(high, Math.max(low, mapped));
  };
}

export type DollarModel = { baseline: number; coefficients: Record<string, number> };

/**
 * The model's price as a function of two features, with every other feature at its training mean:
 * the slice of the model that a 3D scene can draw. ``price = baseline + Σ c_f (x_f − mean_f)``.
 */
export function planeAt(
  model: DollarModel,
  means: Record<string, number>,
  xFeature: string,
  zFeature: string,
): (x: number, z: number) => number {
  const cx = model.coefficients[xFeature] ?? 0;
  const cz = model.coefficients[zFeature] ?? 0;
  const mx = means[xFeature] ?? 0;
  const mz = means[zFeature] ?? 0;
  return (x, z) => model.baseline + cx * (x - mx) + cz * (z - mz);
}

export type GridPoint = { x: number; z: number; value: number };

/** ``f`` sampled on a ``(steps + 1) × (steps + 1)`` grid: rows of increasing z, x increasing within. */
export function gridValues(f: (x: number, z: number) => number, [x0, x1]: Range, [z0, z1]: Range, steps: number): GridPoint[] {
  const points: GridPoint[] = [];
  for (let j = 0; j <= steps; j++) {
    const z = z0 + ((z1 - z0) * j) / steps;
    for (let i = 0; i <= steps; i++) {
      const x = x0 + ((x1 - x0) * i) / steps;
      points.push({ x, z, value: f(x, z) });
    }
  }
  return points;
}

/**
 * An axis range that ignores the most extreme ``tail`` of values at each end, so a few outliers
 * (a neighbourhood averaging 50 rooms per home) don't squash everyone else into one corner.
 */
export function robustRange(values: number[], tail = 0.01): Range {
  if (values.length === 0) return [0, 1];
  const sorted = [...values].sort((a, b) => a - b);
  const cut = Math.min(Math.round(tail * sorted.length), Math.floor((sorted.length - 1) / 2));
  const low = sorted[cut];
  const high = sorted[sorted.length - 1 - cut];
  if (low === high) {
    const pad = Math.abs(low) * 0.1 || 0.5;
    return [low - pad, high + pad];
  }
  return [low, high];
}

export type Checkpoint = { epoch: number; trainLoss: number; model: DollarModel };

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** The model at every epoch a live run recorded, read from its finished checkpoint spans. */
export function checkpointsFromSpans(spans: Span[]): Checkpoint[] {
  const checkpoints = spans.flatMap(({ status, attributes: { epoch, train_loss, baseline, coefficients } }) => {
    if (status !== "ok" || !isNumber(epoch) || !isNumber(train_loss) || !isNumber(baseline)) return [];
    if (typeof coefficients !== "object" || coefficients === null || Array.isArray(coefficients)) return [];
    const numeric = Object.entries(coefficients).filter((entry): entry is [string, number] => isNumber(entry[1]));
    return [{ epoch, trainLoss: train_loss, model: { baseline, coefficients: Object.fromEntries(numeric) } }];
  });
  return checkpoints.sort((a, b) => a.epoch - b.epoch);
}
