"use client";

import { Line } from "@react-three/drei";
import { useMemo } from "react";

import { CHOSEN, QUIET, STAGE } from "./colours";
import { Label } from "./Frame";
import { type Instance, Instances } from "./Instances";
import { NETWORK_CAMERA } from "./network-view";
import type { SceneView } from "./Scene3D";
import { SceneCanvas } from "./SceneCanvas";

type Props = {
  /** 28x28 ink levels: what the network reads. */
  input: Uint8Array;
  /** 8 feature maps, 26x26 each, scaled 0-255 by the strongest response. */
  maps: Uint8Array[];
  /** The same maps after 2x2 max-pooling: 13x13 each. */
  pooled: Uint8Array[];
  probabilities: number[];
  predicted: number;
  view: SceneView;
};

const CENTER_Y = 1.35;
type Plane = { size: number; cell: number; x: number; y: number; z: number };

/** Where each layer's planes stand: left to right in the order data flows, stacks fanned backwards. */
const INPUT: Plane = { size: 28, cell: 0.055, x: -3.0, y: CENTER_Y, z: 0 };
const mapPlane = (k: number): Plane => ({ size: 26, cell: 0.04, x: -0.95 + k * 0.09, y: CENTER_Y + k * 0.05, z: -k * 0.28 });
const poolPlane = (k: number): Plane => ({ size: 13, cell: 0.062, x: 0.95 + k * 0.07, y: CENTER_Y + k * 0.04, z: -k * 0.26 });
const BAR = { x0: 2.35, step: 0.155, width: 0.11, base: 0.5, height: 1.8 };

/** One box per pixel: brighter and raised toward the viewer where the value is high. */
function pixelBoxes(pixels: Uint8Array, plane: Plane, hue: number, saturation: number): Instance[] {
  const half = (plane.size - 1) / 2;
  const boxes: Instance[] = [];
  for (let i = 0; i < plane.size * plane.size; i++) {
    const v = (pixels[i] ?? 0) / 255;
    const row = Math.floor(i / plane.size);
    const col = i % plane.size;
    const depth = 0.012 + 0.11 * v;
    boxes.push({
      position: [plane.x + (col - half) * plane.cell, plane.y + (half - row) * plane.cell, plane.z + depth / 2],
      scale: [plane.cell * 0.9, plane.cell * 0.9, depth],
      hsl: [hue, saturation, 0.07 + 0.6 * v],
    });
  }
  return boxes;
}

const edge = (plane: Plane, side: 1 | -1, top: 1 | -1): [number, number, number] => [
  plane.x + side * (plane.size / 2) * plane.cell,
  plane.y + top * (plane.size / 2) * plane.cell,
  plane.z,
];

/**
 * A digit's trip through the network in 3D: the 28x28 input, what each of the 8 filters found,
 * those maps after pooling, and the 10 scores. Every box is one number the network computed.
 */
export default function NetworkScene({ input, maps, pooled, probabilities, predicted, view }: Props) {
  const items = useMemo<Instance[]>(() => {
    const all = pixelBoxes(input, INPUT, 160, 0.3);
    maps.forEach((map, k) => all.push(...pixelBoxes(map, mapPlane(k), 162, 0.55)));
    pooled.forEach((map, k) => all.push(...pixelBoxes(map, poolPlane(k), 162, 0.55)));
    probabilities.forEach((p, digit) => {
      const height = 0.02 + p * BAR.height;
      all.push({
        position: [BAR.x0 + digit * BAR.step, BAR.base + height / 2, 0],
        scale: [BAR.width, height, BAR.width],
        hsl: digit === predicted ? CHOSEN : QUIET,
      });
    });
    return all;
  }, [input, maps, pooled, probabilities, predicted]);

  const firstMap = mapPlane(0);
  const firstPool = poolPlane(0);
  const links: [number, number, number][][] = [
    [edge(INPUT, 1, 1), edge(firstMap, -1, 1)],
    [edge(INPUT, 1, -1), edge(firstMap, -1, -1)],
    [edge(firstMap, 1, 1), edge(firstPool, -1, 1)],
    [edge(firstMap, 1, -1), edge(firstPool, -1, -1)],
    [edge(firstPool, 1, 1), [BAR.x0 - 0.1, BAR.base + BAR.height, 0]],
    [edge(firstPool, 1, -1), [BAR.x0 - 0.1, BAR.base, 0]],
  ];
  const labelY = 0.18;

  return (
    <SceneCanvas view={view} camera={NETWORK_CAMERA.position} target={NETWORK_CAMERA.target}>
      <Instances items={items} shape="box" reducedMotion={view.reducedMotion} />
      {links.map((points, i) => (
        <Line key={i} points={points} color={STAGE.line} lineWidth={1} />
      ))}
      <Label position={[INPUT.x, labelY, 0]} strong>
        28 × 28 squares
      </Label>
      <Label position={[firstMap.x + 0.3, labelY, 0]} strong>
        8 patterns
      </Label>
      <Label position={[firstPool.x + 0.25, labelY, 0]} strong>
        Kept, smaller
      </Label>
      {probabilities.map((_, digit) => (
        <Label key={digit} position={[BAR.x0 + digit * BAR.step, BAR.base - 0.14, 0]} strong={digit === predicted}>
          {String(digit)}
        </Label>
      ))}
      <Label position={[BAR.x0 + 4.5 * BAR.step, labelY, 0]} strong>
        How sure
      </Label>
    </SceneCanvas>
  );
}
