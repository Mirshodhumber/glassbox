"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { Color, type InstancedMesh, Object3D } from "three";

export type Instance = {
  position: [number, number, number];
  scale: [number, number, number];
  /** Hue in degrees, saturation and lightness 0–1. */
  hsl: [number, number, number];
};

type Props = {
  items: Instance[];
  shape: "box" | "sphere";
  /** Snap to new positions instead of gliding there. */
  reducedMotion: boolean;
  opacity?: number;
};

const STRIDE = 6; // x, y, z, sx, sy, sz
const dummy = new Object3D();
const color = new Color();

/**
 * Many boxes or spheres in one draw call. When ``items`` change, each instance glides from where it
 * is to where it should be: only a transition between two real states, never invented data.
 */
export function Instances({ items, shape, reducedMotion, opacity = 1 }: Props) {
  const mesh = useRef<InstancedMesh>(null);
  const current = useRef<Float32Array | null>(null);
  const invalidate = useThree((state) => state.invalidate);

  const target = useMemo(() => {
    const array = new Float32Array(items.length * STRIDE);
    items.forEach(({ position, scale }, i) => array.set([...position, ...scale], i * STRIDE));
    return array;
  }, [items]);

  const apply = (values: Float32Array) => {
    const m = mesh.current;
    if (!m) return;
    for (let i = 0; i < items.length; i++) {
      const o = i * STRIDE;
      dummy.position.set(values[o], values[o + 1], values[o + 2]);
      dummy.scale.set(values[o + 3], values[o + 4], values[o + 5]);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  };

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    items.forEach(({ hsl: [h, s, l] }, i) => m.setColorAt(i, color.setHSL(h / 360, s, l)));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    if (reducedMotion || !current.current || current.current.length !== target.length) {
      current.current = target.slice();
      apply(current.current);
    }
    invalidate();
    // `apply` only reads refs and `items`, which `target` already tracks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, target, reducedMotion, invalidate]);

  useFrame((_, delta) => {
    const values = current.current;
    if (!values) return;
    const step = 1 - Math.exp(-Math.min(delta, 0.1) * 7);
    let moving = false;
    for (let i = 0; i < values.length; i++) {
      const gap = target[i] - values[i];
      if (Math.abs(gap) > 1e-4) {
        values[i] += gap * step;
        moving = true;
      } else {
        values[i] = target[i];
      }
    }
    if (moving) {
      apply(values);
      invalidate();
    }
  });

  return (
    <instancedMesh key={items.length} ref={mesh} args={[undefined, undefined, items.length]} frustumCulled={false}>
      {shape === "box" ? <boxGeometry args={[1, 1, 1]} /> : <sphereGeometry args={[1, 10, 8]} />}
      <meshStandardMaterial roughness={0.55} metalness={0.05} transparent={opacity < 1} opacity={opacity} />
    </instancedMesh>
  );
}
