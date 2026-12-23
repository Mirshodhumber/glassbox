"use client";

import { useMemo } from "react";

import { errorSticks } from "@/lib/scene";

import { axisLabel, featureAxis, PRICE_LABEL, priceY } from "./axes";
import { Frame } from "./Frame";
import { type Instance, Instances } from "./Instances";
import type { SceneView } from "./Scene3D";
import { SceneCanvas } from "./SceneCanvas";

type Row = Record<string, number>;
type Props = { rows: Row[]; x: string; z: string; target: string; view: SceneView };

/** Green for a near miss, through yellow, to raspberry for the worst ones. */
const severityHsl = (t: number): Instance["hsl"] => [(520 - 182 * t) % 360, 0.75, 0.55];

/**
 * Test neighbourhoods the model never saw: a pale dot at the real price, and a stick from it to
 * the model's guess. Long raspberry sticks are the big misses.
 */
export default function EvaluateScene({ rows, x, z, target, view }: Props) {
  const xAxis = useMemo(() => featureAxis(rows, x), [rows, x]);
  const zAxis = useMemo(() => featureAxis(rows, z), [rows, z]);

  const { dots, sticks } = useMemo(() => {
    const scored = errorSticks(rows.map((r) => ({ median_house_value: r[target], predicted: r.predicted })));
    const dots: Instance[] = [];
    const sticks: Instance[] = [];
    rows.forEach((r, i) => {
      const { actual, predicted, severity } = scored[i];
      const px = xAxis.scale(r[x]);
      const pz = zAxis.scale(r[z]);
      const ya = priceY(actual);
      const yp = priceY(predicted);
      dots.push({ position: [px, ya, pz], scale: [0.03, 0.03, 0.03], hsl: [0, 0, 0.92] });
      sticks.push({ position: [px, (ya + yp) / 2, pz], scale: [0.016, Math.max(Math.abs(yp - ya), 0.002), 0.016], hsl: severityHsl(severity) });
    });
    return { dots, sticks };
  }, [rows, x, z, target, xAxis, zAxis]);

  return (
    <SceneCanvas view={view} camera={[6.4, 3.6, 6.4]} target={[0, 1.1, 0]}>
      <Frame x={axisLabel(x, xAxis)} z={axisLabel(z, zAxis)} y={PRICE_LABEL} />
      <Instances items={sticks} shape="box" reducedMotion={view.reducedMotion} />
      <Instances items={dots} shape="sphere" reducedMotion={view.reducedMotion} />
    </SceneCanvas>
  );
}
