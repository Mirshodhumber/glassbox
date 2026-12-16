"use client";

import { useMemo } from "react";

import { extent, priceHsl } from "@/lib/charts";

import { axisLabel, featureAxis, PRICE_LABEL, priceY } from "./axes";
import { Frame } from "./Frame";
import { type Instance, Instances } from "./Instances";
import type { SceneView } from "./Scene3D";
import { SceneCanvas } from "./SceneCanvas";

type Props = { rows: Record<string, number>[]; x: string; z: string; target: string; view: SceneView };

/** Every sampled neighbourhood as a dot: two chosen features across the floor, price upward. */
export default function FeaturesScene({ rows, x, z, target, view }: Props) {
  const xAxis = useMemo(() => featureAxis(rows, x), [rows, x]);
  const zAxis = useMemo(() => featureAxis(rows, z), [rows, z]);

  const items = useMemo<Instance[]>(() => {
    const [low, high] = extent(rows.map((r) => r[target]));
    return rows.map((r) => ({
      position: [xAxis.scale(r[x]), priceY(r[target]), zAxis.scale(r[z])],
      scale: [0.045, 0.045, 0.045],
      hsl: priceHsl(r[target], low, high),
    }));
  }, [rows, x, z, target, xAxis, zAxis]);

  return (
    <SceneCanvas view={view} camera={[6.2, 4.2, 6.6]} target={[0, 1.1, 0]}>
      <Frame x={axisLabel(x, xAxis)} z={axisLabel(z, zAxis)} y={PRICE_LABEL} />
      <Instances items={items} shape="sphere" reducedMotion={view.reducedMotion} />
    </SceneCanvas>
  );
}
