import { extent } from "@/lib/charts";
import { clampedScale } from "@/lib/scene";

import type { Instance } from "./Instances";

export const PRICE_CEILING = 500_001;
export const MAP_HEIGHT = 1.3; // short columns, so the coastline stays readable
const half = 5 / 2;

type Located = { longitude: number; latitude: number };

/** Longitude and latitude to floor coordinates, one scale for both so California keeps its shape. */
export function mapProjection(points: Located[]): (p: Located) => [number, number] {
  const [lon0, lon1] = extent(points.map((p) => p.longitude));
  const [lat0, lat1] = extent(points.map((p) => p.latitude));
  const span = Math.max(lon1 - lon0, lat1 - lat0) || 1;
  const size = half * 2 * 0.92;
  const lonMid = (lon0 + lon1) / 2;
  const latMid = (lat0 + lat1) / 2;
  return ({ longitude, latitude }) => [((longitude - lonMid) / span) * size, (-(latitude - latMid) / span) * size];
}

export const columnHeight = clampedScale([0, PRICE_CEILING], [0.02, MAP_HEIGHT]);

/** A column standing on the map: ``height`` 0 hides it in the floor. */
export function column([x, z]: [number, number], height: number, hsl: Instance["hsl"]): Instance {
  const h = Math.max(height, 0.001);
  return { position: [x, h / 2, z], scale: [0.05, h, 0.05], hsl };
}
