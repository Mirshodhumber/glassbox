"use client";

import type { CleanPoint } from "@glassbox/api-client";
import { useMemo } from "react";

import { extent, priceHsl } from "@/lib/charts";

import { Frame } from "./Frame";
import { column, columnHeight, MAP_HEIGHT, mapProjection } from "./geo";
import { Instances } from "./Instances";
import type { SceneView } from "./Scene3D";
import { SceneCanvas } from "./SceneCanvas";

type Props = {
  points: CleanPoint[];
  applied: ReadonlySet<string>;
  ruleHsl: Record<string, [number, number, number]>;
  view: SceneView;
};

/**
 * The map again, with every rule's removed rows lit in that rule's colour. Applying a rule sinks its
 * rows into the floor; kept rows stay, dimmed so the removed ones stand out.
 */
export default function CleanScene({ points, applied, ruleHsl, view }: Props) {
  const project = useMemo(() => mapProjection(points), [points]);
  const [low, high] = useMemo(() => extent(points.map((p) => p.value)), [points]);

  const items = useMemo(
    () =>
      points.map((p) => {
        if (p.removed_by === null) {
          const [h] = priceHsl(p.value, low, high);
          return column(project(p), columnHeight(p.value), [h, 0.3, 0.32]);
        }
        const gone = applied.has(p.removed_by);
        return column(project(p), gone ? 0 : columnHeight(p.value), ruleHsl[p.removed_by] ?? [0, 0, 0.8]);
      }),
    [points, applied, ruleHsl, project, low, high],
  );

  return (
    <SceneCanvas view={view} camera={[1.2, 6.2, 5.4]} target={[0, 0.2, 0.2]}>
      <Frame x={{ title: "West → East" }} z={{ title: "North → South" }} y={{ title: "Home value", low: "$0", high: "$500k" }} height={MAP_HEIGHT} />
      <Instances items={items} shape="box" reducedMotion={view.reducedMotion} />
    </SceneCanvas>
  );
}
