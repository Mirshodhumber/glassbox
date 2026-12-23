"use client";

import { Line } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";

import { STAGE } from "./colours";

export const WIDTH = 5; // x and z run from -2.5 to 2.5
export const HEIGHT = 3; // y runs from 0 to HEIGHT unless a scene says otherwise

type AxisLabel = { title: string; low?: string; high?: string };

type Props = { x: AxisLabel; z: AxisLabel; y?: AxisLabel; height?: number };

/** Text drawn onto a small canvas and shown as a sprite, so labels always face the camera. */
export function Label({ position, children, strong = false }: { position: [number, number, number]; children: string; strong?: boolean }) {
  const { texture, aspect } = useMemo(() => {
    const scale = 4;
    const font = `${strong ? 600 : 400} ${11 * scale}px ui-sans-serif, system-ui, sans-serif`;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return { texture: null, aspect: 1 };
    context.font = font;
    const width = Math.ceil(context.measureText(children).width) + 8 * scale;
    const height = 16 * scale;
    canvas.width = width;
    canvas.height = height;
    context.font = font;
    context.fillStyle = strong ? STAGE.labelStrong : STAGE.label;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(children, width / 2, height / 2);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return { texture: map, aspect: width / height };
  }, [children, strong]);

  useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;

  const size = 0.17;
  return (
    <sprite position={position} scale={[size * aspect, size, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  );
}

const half = WIDTH / 2;

/** The floor grid, a vertical axis and their labels: the box every scene's data sits in. */
export function Frame({ x, z, y, height = HEIGHT }: Props) {
  return (
    <group>
      <gridHelper args={[WIDTH, 10, STAGE.grid, STAGE.gridFaint]} />
      <Line
        points={[
          [-half, 0, -half],
          [half, 0, -half],
          [half, 0, half],
          [-half, 0, half],
          [-half, 0, -half],
        ]}
        color={STAGE.line}
        lineWidth={1}
      />
      {y && (
        <Line
          points={[
            [-half, 0, -half],
            [-half, height, -half],
          ]}
          color={STAGE.line}
          lineWidth={1}
        />
      )}

      <Label position={[0, 0, half + 0.45]} strong>
        {x.title}
      </Label>
      {x.low && <Label position={[-half, 0, half + 0.2]}>{x.low}</Label>}
      {x.high && <Label position={[half, 0, half + 0.2]}>{x.high}</Label>}

      <Label position={[half + 0.6, 0, 0]} strong>
        {z.title}
      </Label>
      {z.low && <Label position={[half + 0.45, 0, -half + 0.3]}>{z.low}</Label>}
      {z.high && <Label position={[half + 0.45, 0, half - 0.3]}>{z.high}</Label>}

      {y && (
        <Label position={[-half, height + 0.3, -half]} strong>
          {y.title}
        </Label>
      )}
      {y?.low && <Label position={[-half - 0.4, 0.05, -half]}>{y.low}</Label>}
      {y?.high && <Label position={[-half - 0.4, height, -half]}>{y.high}</Label>}
    </group>
  );
}
