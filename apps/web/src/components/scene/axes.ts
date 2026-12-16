import { formatFeature, formatNumber } from "@/lib/format";
import { clampedScale, type Range, robustRange } from "@/lib/scene";

import { HEIGHT, WIDTH } from "./Frame";
import { PRICE_CEILING } from "./geo";

type Row = Record<string, number>;

/** Price to height: the same scale in every scatter scene, so $250k always sits at the same height. */
export const priceY = clampedScale([0, PRICE_CEILING], [0, HEIGHT]);

export type FeatureAxis = { range: Range; scale: (value: number) => number };

/** One feature across the floor, its outliers trimmed so the bulk of the data fills the width. */
export function featureAxis(rows: Row[], feature: string): FeatureAxis {
  const range = robustRange(rows.map((r) => r[feature] ?? 0));
  return { range, scale: clampedScale(range, [-WIDTH / 2, WIDTH / 2]) };
}

export function axisLabel(feature: string, { range }: FeatureAxis) {
  return { title: formatFeature(feature), low: formatNumber(range[0]), high: formatNumber(range[1]) };
}

export const PRICE_LABEL = { title: "Home value", low: "$0", high: "$500k" };
