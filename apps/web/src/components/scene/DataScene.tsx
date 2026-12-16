"use client";

import type { GeoPoint } from "@glassbox/api-client";
import { useMemo } from "react";

import { extent, priceHsl } from "@/lib/charts";

import { Frame } from "./Frame";
import { column, columnHeight, MAP_HEIGHT, mapProjection } from "./geo";
import { Instances } from "./Instances";
import type { SceneView } from "./Scene3D";
import { SceneCanvas } from "./SceneCanvas";

/** Every sampled neighbourhood as a column on the map: height and colour are its median home value. */
export default function DataScene({ points, view }: { points: GeoPoint[]; view: SceneView }) {
  const items = useMemo(() => {
    const project = mapProjection(points);
    const [low, high] = extent(points.map((p) => p.value));
    return points.map((p) => column(project(p), columnHeight(p.value), priceHsl(p.value, low, high)));
  }, [points]);

  return (
    <SceneCanvas view={view} camera={[1.2, 6.2, 5.4]} target={[0, 0.2, 0.2]}>
      <Frame x={{ title: "West → East" }} z={{ title: "North → South" }} y={{ title: "Home value", low: "$0", high: "$500k" }} height={MAP_HEIGHT} />
      <Instances items={items} shape="box" reducedMotion={view.reducedMotion} />
    </SceneCanvas>
  );
}
