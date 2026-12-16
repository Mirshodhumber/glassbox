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
};

const button = "rounded-md px-2 py-1 text-[11px] text-zinc-400 ring-1 ring-white/10 hover:bg-white/5 hover:text-zinc-100";

/** Decides between the 3D scene and its 2D fallback, and frames either with controls and a description. */
export function Scene3D({ label, description, fallback, controls, scene }: Props) {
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
    <figure className="rounded-2xl bg-zinc-900/60 p-3 ring-1 ring-white/10">
      <div className="flex items-center justify-between gap-3 px-1 pb-2">
        <p className="text-sm font-medium text-zinc-200">{label}</p>
        <div className="flex gap-1.5">
          {show3D && !reducedMotion && (
            <button type="button" className={button} onClick={() => setRotating((r) => !r)}>
              {rotating ? "Pause" : "Rotate"}
            </button>
          )}
          {show3D && (
            <button type="button" className={button} onClick={() => setResetKey((k) => k + 1)}>
              Reset view
            </button>
          )}
          {can3D && (
            <button type="button" className={button} aria-pressed={prefer2D} onClick={() => setPrefer2D((p) => !p)}>
              {prefer2D ? "Show 3D" : "Show 2D"}
            </button>
          )}
        </div>
      </div>

      {!known ? (
        <div aria-hidden className="aspect-[4/3] animate-pulse rounded-xl bg-white/[0.03]" />
      ) : show3D ? (
        <div key={resetKey} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-zinc-950/60">
          {scene({ autoRotate: rotating && !reducedMotion, reducedMotion })}
          <p aria-hidden className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-zinc-500">
            Drag to turn · scroll to zoom
          </p>
        </div>
      ) : (
        <div className="px-1">{fallback}</div>
      )}

      {controls && <div className="mt-3 px-1">{controls}</div>}
      <figcaption className="mt-3 px-1 text-xs leading-relaxed text-zinc-500">{description}</figcaption>
    </figure>
  );
}

/** The scene area while station data loads, or when it can't. */
export function ScenePlaceholder({ children }: { children?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-zinc-900/60 p-3 ring-1 ring-white/10">
      <div className="grid aspect-[4/3] place-items-center rounded-xl bg-white/[0.03] p-6 text-center">
        {children ?? <span className="sr-only">Loading the scene…</span>}
      </div>
    </div>
  );
}
