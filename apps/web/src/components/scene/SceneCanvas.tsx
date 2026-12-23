"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type { ReactNode } from "react";

import type { SceneView } from "./Scene3D";
import { FOV } from "./stage";

type Props = {
  view: SceneView;
  children: ReactNode;
  camera?: [number, number, number];
  /** Where the camera looks and orbits around. */
  target?: [number, number, number];
};

/**
 * The shared stage for every scene: camera, light and orbit controls. Frames are only drawn while
 * something moves (``frameloop="demand"``) unless it is auto-rotating, which keeps idle pages cool.
 */
export function SceneCanvas({ view, children, camera = [6, 4.5, 7], target = [0, 1, 0] }: Props) {
  return (
    <Canvas
      camera={{ position: camera, fov: FOV }}
      dpr={[1, 2]}
      flat // keep colours as chosen: yellow here must be the yellow used on the page
      frameloop={view.autoRotate ? "always" : "demand"}
      aria-hidden
    >
      <ambientLight intensity={1.8} />
      <directionalLight position={[6, 10, 4]} intensity={1.9} />
      <directionalLight position={[-6, 4, -4]} intensity={0.6} />
      {children}
      <OrbitControls
        makeDefault
        target={target}
        autoRotate={view.autoRotate}
        autoRotateSpeed={0.5}
        enableDamping={!view.reducedMotion}
        enablePan={false}
        minDistance={4}
        maxDistance={18}
        maxPolarAngle={Math.PI / 2.05}
      />
    </Canvas>
  );
}
