"use client";

import type { EngineRun } from "@glassbox/api-client";
import { useCallback, useEffect, useState } from "react";

export type Position = { step: number; part: number };

/** The next part to show, moving on to the next token after "pick"; null at the very end. */
export function advance(at: Position, steps: number, parts: number): Position | null {
  if (at.part < parts - 1) return { step: at.step, part: at.part + 1 };
  if (at.step < steps - 1) return { step: at.step + 1, part: 0 };
  return null;
}

/** The part before, moving back to the previous token's "pick"; null at the very start. */
export function retreat(at: Position, parts: number): Position | null {
  if (at.part > 0) return { step: at.step, part: at.part - 1 };
  if (at.step > 0) return { step: at.step - 1, part: parts - 1 };
  return null;
}

type State = Position & { run: EngineRun; playing: boolean };

/**
 * Steps through a finished run one part at a time. A new run starts again from its first part and
 * plays; the example the page opens with waits, paused, for the visitor.
 */
export function useEnginePlayback(run: EngineRun, speedMs: number) {
  const [state, setState] = useState<State>({ run, step: 0, part: 0, playing: false });
  const current = state.run === run ? state : { run, step: 0, part: 0, playing: true };
  if (current !== state) setState(current);

  const steps = run.steps.length;
  const parts = run.steps[0]?.parts.length ?? 0;

  const next = useCallback(
    () =>
      setState((s) => {
        const to = advance(s, steps, parts);
        return to ? { ...s, ...to } : { ...s, playing: false };
      }),
    [steps, parts],
  );
  const prev = useCallback(() => setState((s) => ({ ...s, ...(retreat(s, parts) ?? s), playing: false })), [parts]);
  const seek = useCallback((step: number, part: number) => setState((s) => ({ ...s, step, part, playing: false })), []);
  const play = useCallback(
    () => setState((s) => (advance(s, steps, parts) ? { ...s, playing: true } : { ...s, step: 0, part: 0, playing: true })),
    [steps, parts],
  );
  const pause = useCallback(() => setState((s) => ({ ...s, playing: false })), []);

  useEffect(() => {
    if (!current.playing) return;
    const timer = setTimeout(next, speedMs);
    return () => clearTimeout(timer);
  }, [current.playing, current.step, current.part, speedMs, next]);

  return { step: current.step, part: current.part, playing: current.playing, play, pause, next, prev, seek };
}
