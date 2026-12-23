"use client";

import { Line } from "@react-three/drei";
import { useMemo } from "react";

import { formatCompactMoney, formatFeature } from "@/lib/format";
import { clampedScale, towerSegments } from "@/lib/scene";

import { BASE, DOWN, STAGE, UP } from "./colours";
import { HEIGHT, Label, WIDTH } from "./Frame";
import { PRICE_CEILING } from "./geo";
import { type Instance, Instances } from "./Instances";
import type { SceneView } from "./Scene3D";
import { SceneCanvas } from "./SceneCanvas";

type Props = { baseline: number; contributions: Record<string, number>; price: number; view: SceneView };

const BLOCK = 0.38;
/** Short names that fit under a block; the full names are in the sliders and the description. */
const SHORT: Record<string, string> = {
  baseline: "Average",
  median_income: "Income",
  house_age: "Age",
  rooms_per_household: "Rooms",
  bedrooms_per_room: "Bedrooms",
  people_per_household: "Occupancy",
  latitude: "Latitude",
  longitude: "Longitude",
};
const signed = (value: number) => `${value < 0 ? "−" : "+"}${formatCompactMoney(Math.abs(value))}`;

/**
 * The prediction as a tower, left to right: the baseline, then one block per feature, rising for a
 * positive contribution and dropping for a negative one, ending at the predicted price.
 */
export default function PredictScene({ baseline, contributions, price, view }: Props) {
  const segments = useMemo(() => towerSegments(baseline, contributions), [baseline, contributions]);
  // The usual scale runs from $0 to the $500k census cap; it stretches only when a tower goes past
  // either end, so extreme slider settings stay in view instead of being cut off.
  const yScale = useMemo(() => {
    const ends = segments.flatMap((seg) => [seg.from, seg.to]);
    const low = Math.min(0, ...ends);
    const high = Math.max(PRICE_CEILING, ...ends.map((v) => v * 1.08));
    return clampedScale([low, high], [0, HEIGHT]);
  }, [segments]);
  const step = WIDTH / segments.length;
  const xAt = (i: number) => -WIDTH / 2 + step * (i + 0.5);

  const blocks = useMemo<Instance[]>(
    () =>
      segments.map(({ feature, from, to }, i) => {
        const y0 = yScale(from);
        const y1 = yScale(to);
        const hsl: Instance["hsl"] = feature === "baseline" ? BASE : to >= from ? UP : DOWN;
        return { position: [xAt(i), (y0 + y1) / 2, 0], scale: [BLOCK, Math.max(Math.abs(y1 - y0), 0.004), BLOCK], hsl };
      }),
    // xAt depends only on segments.length, which `segments` already tracks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [segments, yScale],
  );

  const top = yScale(price);
  const floor = yScale(0);
  return (
    <SceneCanvas view={view} camera={[0.4, 1.9, 6.3]} target={[0, 1.4, 0]}>
      <gridHelper args={[WIDTH + 0.6, 12, STAGE.grid, STAGE.gridFaint]} position={[0, floor, 0]} />
      <Instances items={blocks} shape="box" reducedMotion={view.reducedMotion} />
      {segments.map(({ feature, from, to }, i) => (
        <group key={feature}>
          <Label position={[xAt(i), Math.max(yScale(from), yScale(to)) + 0.16, 0.2]}>
            {feature === "baseline" ? formatCompactMoney(to) : signed(to - from)}
          </Label>
          <Label position={[xAt(i), floor - 0.18, BLOCK]} strong>
            {SHORT[feature] ?? formatFeature(feature)}
          </Label>
        </group>
      ))}
      <Line
        points={[
          [-WIDTH / 2 - 0.2, top, 0],
          [WIDTH / 2 + 0.2, top, 0],
        ]}
        color={STAGE.chosen}
        lineWidth={1.5}
        dashed
        dashSize={0.08}
        gapSize={0.06}
      />
      <Label position={[WIDTH / 2 - 0.5, top + 0.38, 0]} strong>
        {`Predicted ${formatCompactMoney(price)}`}
      </Label>
    </SceneCanvas>
  );
}
