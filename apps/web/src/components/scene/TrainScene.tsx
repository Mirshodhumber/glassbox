"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo } from "react";
import { BufferAttribute, BufferGeometry, Color, DoubleSide } from "three";

import { extent, priceHsl } from "@/lib/charts";
import { type DollarModel, gridValues, planeAt } from "@/lib/scene";

import { axisLabel, type FeatureAxis, featureAxis, PRICE_LABEL, priceY } from "./axes";
import { Frame } from "./Frame";
import { type Instance, Instances } from "./Instances";
import type { SceneView } from "./Scene3D";
import { SceneCanvas } from "./SceneCanvas";

const STEPS = 20;
const color = new Color();

type SurfaceProps = {
  model: DollarModel;
  means: Record<string, number>;
  x: string;
  z: string;
  xAxis: FeatureAxis;
  zAxis: FeatureAxis;
  prices: [number, number];
};

/** The model's prediction over the floor, with every other feature at its average. */
function ModelSurface({ model, means, x, z, xAxis, zAxis, prices }: SurfaceProps) {
  const invalidate = useThree((state) => state.invalidate);

  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    const count = (STEPS + 1) ** 2;
    g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(count * 3), 3));
    const index: number[] = [];
    for (let j = 0; j < STEPS; j++) {
      for (let i = 0; i < STEPS; i++) {
        const a = j * (STEPS + 1) + i;
        const c = a + STEPS + 1;
        index.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }
    g.setIndex(index);
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useLayoutEffect(() => {
    const grid = gridValues(planeAt(model, means, x, z), xAxis.range, zAxis.range, STEPS);
    const position = geometry.getAttribute("position") as BufferAttribute;
    const colors = geometry.getAttribute("color") as BufferAttribute;
    grid.forEach((p, k) => {
      position.setXYZ(k, xAxis.scale(p.x), priceY(p.value), zAxis.scale(p.z));
      const [h, s, l] = priceHsl(p.value, prices[0], prices[1]);
      color.setHSL(h / 360, s, l);
      colors.setXYZ(k, color.r, color.g, color.b);
    });
    position.needsUpdate = true;
    colors.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    invalidate();
  }, [geometry, model, means, x, z, xAxis, zAxis, prices, invalidate]);

  return (
    <group>
      <mesh geometry={geometry}>
        <meshStandardMaterial vertexColors side={DoubleSide} transparent opacity={0.62} roughness={0.7} depthWrite={false} />
      </mesh>
      <mesh geometry={geometry}>
        <meshBasicMaterial wireframe color="#ffffff" transparent opacity={0.1} />
      </mesh>
    </group>
  );
}

type Props = {
  rows: Record<string, number>[];
  means: Record<string, number>;
  model: DollarModel;
  x: string;
  z: string;
  target: string;
  view: SceneView;
};

/** Training neighbourhoods as dots, and the surface the model predicts at the chosen epoch. */
export default function TrainScene({ rows, means, model, x, z, target, view }: Props) {
  const xAxis = useMemo(() => featureAxis(rows, x), [rows, x]);
  const zAxis = useMemo(() => featureAxis(rows, z), [rows, z]);
  const prices = useMemo(() => extent(rows.map((r) => r[target])), [rows, target]);

  const items = useMemo<Instance[]>(
    () =>
      rows.map((r) => {
        const [h] = priceHsl(r[target], prices[0], prices[1]);
        return {
          position: [xAxis.scale(r[x]), priceY(r[target]), zAxis.scale(r[z])],
          scale: [0.035, 0.035, 0.035],
          hsl: [h, 0.55, 0.62],
        };
      }),
    [rows, x, z, target, xAxis, zAxis, prices],
  );

  return (
    <SceneCanvas view={view} camera={[6.4, 3.6, 6.4]} target={[0, 1.1, 0]}>
      <Frame x={axisLabel(x, xAxis)} z={axisLabel(z, zAxis)} y={PRICE_LABEL} />
      <Instances items={items} shape="sphere" reducedMotion={view.reducedMotion} />
      <ModelSurface model={model} means={means} x={x} z={z} xAxis={xAxis} zAxis={zAxis} prices={prices} />
    </SceneCanvas>
  );
}
