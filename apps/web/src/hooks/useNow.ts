"use client";

import { useEffect, useState } from "react";

/**
 * The current time, ticking while `active` so running steps visibly grow.
 * Starts at 0 and reads the clock only in effects, so prerendering stays deterministic.
 */
export function useNow(active: boolean, intervalMs = 100): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [active, intervalMs]);
  return now;
}
