"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

import { useReducedMotion } from "@/hooks/useMediaQuery";
import type { Painter } from "@/lib/pictures/engine";

import "../tour/tour.css";
import "./draw.css";
import { atStep, type DrawState, type Scene, START, STOPS } from "./state";
import { HALFWAY_TEXT, STEPS } from "./steps";
import { usePainter } from "./usePainter";

/** Slow enough to see each stop. */
const PLAY_PACE_MS = 260;
/** The step that compares the two recipes; the 2020 model loads only once it's close. */
const COMPARING = STEPS.findIndex((s) => s.name === "Newer machines need fewer stops");

export function PictureTour() {
  const [step, setStep] = useState(0);
  const painter = usePainter("2024");
  const older = usePainter("2020", step >= COMPARING - 1);
  return (
    <PictureMachine
      painter={painter.data ?? null}
      older={older.data ?? null}
      olderFailed={older.isError}
      failed={painter.isError}
      onRetry={() => void painter.refetch()}
      onStep={setStep}
    />
  );
}

type Props = {
  painter: Painter | null;
  older?: Painter | null;
  olderFailed?: boolean;
  failed?: boolean;
  onRetry?: () => void;
  onStep?: (step: number) => void;
  start?: Partial<DrawState>;
};

/** The picture machine and its nine steps, in the same glass box as the word machine. */
export function PictureMachine({ painter, older = null, olderFailed = false, failed = false, onRetry, onStep, start }: Props) {
  const [state, setState] = useState<DrawState>({ ...START, ...start });
  const set = (change: Partial<DrawState>) => setState((s) => ({ ...s, ...change }));
  const title = useRef<HTMLHeadingElement>(null);
  const reducedMotion = useReducedMotion();
  const scene: Scene | null = painter ? { painter, older, olderFailed, state, set } : null;
  const step = STEPS[state.step];
  const last = STEPS.length - 1;

  useEffect(() => {
    if (!state.playing) return;
    const advance = () =>
      setState((s) => {
        const stop = Math.min(STOPS, s.stop + 1);
        return { ...s, stop, playing: stop < STOPS };
      });
    const timer = setTimeout(advance, reducedMotion ? 0 : PLAY_PACE_MS);
    return () => clearTimeout(timer);
  }, [state.playing, state.stop, reducedMotion]);

  const go = (to: number) => {
    setState((s) => atStep(s, to));
    onStep?.(to);
    if (window.innerWidth < 861) window.scrollTo({ top: 0 });
  };
  const takeCoverOff = (e: FormEvent) => {
    e.preventDefault();
    go(1);
    title.current?.focus({ preventScroll: true }); // the button is about to disappear
  };

  return (
    <div className="tour draw">
      <div className="stage">
        <section className="say">
          <h1 ref={title} tabIndex={-1}>
            {step.name}
          </h1>
          <div aria-live="polite">{scene ? step.text(scene) : state.step === 0 ? HALFWAY_TEXT : <Waiting failed={failed} onRetry={onRetry} />}</div>
          <div className="act">
            {state.step === 0 ? (
              <form onSubmit={takeCoverOff}>
                <label>
                  Your guess
                  <input autoComplete="off" inputMode="numeric" maxLength={12} value={state.guess} onChange={(e) => set({ guess: e.target.value })} />
                </label>
                <button className="btn btn-main">Take the cover off</button>
              </form>
            ) : (
              scene && step.act?.(scene)
            )}
          </div>
        </section>

        <section className={`box ${state.step > 0 ? "open" : ""}`} aria-label="The machine">
          <div className="belt">
            {scene ? step.belt(scene) : <p className="note">Loading the machine…</p>}
          </div>
          <div className="inside">
            <div className="works">{scene && step.works(scene)}</div>
            <div className="cover" aria-hidden>
              What happens in here?
            </div>
          </div>
        </section>

        <nav className="steps" aria-label="Steps">
          <button type="button" className="btn" disabled={state.step === 0} onClick={() => go(state.step - 1)}>
            Back
          </button>
          <div>
            <span className="where">
              Step {state.step + 1} of {STEPS.length}
            </span>
            <ol>
              {STEPS.map((s, i) => (
                <li key={s.name}>
                  <button
                    type="button"
                    className={i < state.step ? "done" : ""}
                    aria-label={`Step ${i + 1}: ${s.name}`}
                    aria-current={i === state.step ? "step" : undefined}
                    title={s.name}
                    onClick={() => go(i)}
                  />
                </li>
              ))}
            </ol>
          </div>
          <button
            type="button"
            className={`btn btn-main ${state.step === 0 ? "invisible" : ""}`}
            onClick={() => go(state.step === last ? 0 : state.step + 1)}
          >
            {state.step === last ? "Start again" : "Next"}
          </button>
        </nav>
      </div>

      <details className="deep">
        <summary>See the real numbers for this step</summary>
        <div>{scene ? step.deep(scene) : <Waiting failed={failed} onRetry={onRetry} />}</div>
      </details>
    </div>
  );
}

function Waiting({ failed, onRetry }: { failed: boolean; onRetry?: () => void }) {
  if (!failed) return <p>Loading the machine…</p>;
  return (
    <>
      <p role="alert">The machine didn&apos;t load. Check your connection, then try again.</p>
      <button type="button" className="btn" onClick={onRetry}>
        Try again
      </button>
    </>
  );
}
