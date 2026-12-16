"use client";

import { useSyncExternalStore } from "react";

let supported: boolean | undefined;

/** Try once to create a WebGL context, then release it: browsers allow only a few at a time. */
function detect(): boolean {
  if (supported === undefined) {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
      supported = gl !== null;
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      supported = false;
    }
  }
  return supported;
}

const subscribe = () => () => {};

/** Whether this browser can draw WebGL; ``null`` on the server, where it is unknown. */
export function useWebGL(): boolean | null {
  return useSyncExternalStore(subscribe, detect, () => null);
}
