"use client";

import { type ReactNode, useState } from "react";

import { useMediaQuery, useReducedMotion } from "@/hooks/useMediaQuery";
import { useWebGL } from "@/hooks/useWebGL";

export type SceneView = { autoRotate: boolean; reducedMotion: boolean };

type Props = {
  /** A short title shown above the scene. */
  label: string;
  /** The scene in words, from the same data: what a screen reader announces. */
  description: string;
  /** The 2D chart shown instead on phones, without WebGL, or on request. */
  fallback: ReactNode;
  /** Controls that drive the scene (toggles, sliders). They work in both 2D and 3D. */
  controls?: ReactNode;
  /** Renders the 3D scene. Scenes are lazy-loaded, so three.js is only fetched when this runs. */
  scene: (view: SceneView) => ReactNode;
  /** For a scene much wider than it is tall. */
  low?: boolean;
};

/** Decides between the 3D scene and its 2D fallback, and frames either with controls and a description. */
export function Scene3D({ label, description, fallback, controls, scene, low = false }: Props) {
  const shape = low ? "aspect-video" : "aspect-[4/3]";
  const webgl = useWebGL();
  const wide = useMediaQuery("(min-width: 768px)");
  const reducedMotion = useReducedMotion();
  const [prefer2D, setPrefer2D] = useState(false);
  const [rotating, setRotating] = useState(true);
  const [resetKey, setResetKey] = useState(0);

  const known = webgl !== null && wide !== null;
  const can3D = webgl === true && wide === true;
  const show3D = can3D && !prefer2D;

  return (
    <figure className="border-4 border-edge bg-pane">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <p className="font-semibold">{label}</p>
        <div className="flex gap-1.5">
          {show3D && !reducedMotion && (
            <button type="button" className="chip" onClick={() => setRotating((r) => !r)}>
              {rotating ? "Pause" : "Rotate"}
            </button>
          )}
          {show3D && (
            <button type="button" className="chip" onClick={() => setResetKey((k) => k + 1)}>
              Reset view
            </button>
          )}
          {can3D && (
            <button type="button" className="chip" aria-pressed={prefer2D} onClick={() => setPrefer2D((p) => !p)}>
              {prefer2D ? "Show 3D" : "Show 2D"}
            </button>
          )}
        </div>
      </div>

      {!known ? (
        <div aria-hidden className={`${shape} bg-shut`} />
      ) : show3D ? (
        <div key={resetKey} className={`relative ${shape} overflow-hidden bg-shut`}>
          {scene({ autoRotate: rotating && !reducedMotion, reducedMotion })}
          <p aria-hidden className="pointer-events-none absolute bottom-2 left-3 text-xs text-soft">
            Drag to turn, scroll to zoom
          </p>
        </div>
      ) : (
        <div className="px-4">{fallback}</div>
      )}

      {controls && <div className="mt-4 px-4">{controls}</div>}
      <figcaption className="px-4 py-4 text-xs text-soft">{description}</figcaption>
    </figure>
  );
}

/** The scene area while station data loads, or when it can't. */
export function ScenePlaceholder({ children }: { children?: ReactNode }) {
  return (
    <div className="border-4 border-edge bg-pane">
      <div className="grid aspect-[4/3] place-items-center p-6 text-center">
        {children ?? <span className="sr-only">Loading the scene…</span>}
      </div>
    </div>
  );
}
