"use client";

import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";

import { useReducedMotion } from "@/hooks/useMediaQuery";
import type { Engine } from "@/lib/mini/engine";
import { readSentence } from "@/lib/mini/words";

import { OwnSentence } from "./OwnSentence";
import { PlainTiles } from "./parts";
import { atStep, type Scene, START, type TourState } from "./state";
import { isOver, nextPiece, STEPS, WHAT_COMES_NEXT } from "./steps";
import { useMini } from "./useMini";
import "./tour.css";

/** Slow enough to read each piece as it lands. */
const WRITING_PACE_MS = 420;

export function Tour() {
  const mini = useMini();
  return <Machine engine={mini.data ?? null} failed={mini.isError} onRetry={() => void mini.refetch()} />;
}

type Props = { engine: Engine | null; failed?: boolean; onRetry?: () => void; start?: Partial<TourState> };

/** The machine and its ten steps. The sentence stays in the same place while each step opens one more part. */
export function Machine({ engine, failed = false, onRetry, start }: Props) {
  const [state, setState] = useState<TourState>({ ...START, ...start });
  const set = (change: Partial<TourState>) => setState((s) => ({ ...s, ...change }));
  const title = useRef<HTMLHeadingElement>(null);
  const reducedMotion = useReducedMotion();

  const sentence = useMemo(() => (engine ? readSentence(engine, state.text) : null), [engine, state.text]);
  const scene: Scene | null = engine && sentence ? { engine, sentence, state, set } : null;
  const step = STEPS[state.step];
  const last = STEPS.length - 1;

  useEffect(() => {
    if (!state.writing || !engine || !sentence) return;
    const timer = setTimeout(() => {
      const now: Scene = { engine, sentence, state, set: () => undefined };
      setState((s) => (isOver(now) ? { ...s, writing: false } : { ...s, story: [...state.story, nextPiece(now)] }));
    }, WRITING_PACE_MS);
    return () => clearTimeout(timer);
  }, [engine, sentence, state]);

  const scrollUp = () => window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  const go = (to: number) => {
    setState((s) => atStep(s, to));
    if (window.innerWidth < 861) window.scrollTo({ top: 0 });
  };
  const takeCoverOff = (e: FormEvent) => {
    e.preventDefault();
    go(1);
    title.current?.focus({ preventScroll: true }); // the button is about to disappear
  };
  const putIn = (text: string) => {
    setState((s) => ({ ...atStep(s, 0), text, guess: "", picked: null }));
    title.current?.focus({ preventScroll: true });
    scrollUp();
  };

  return (
    <div className="tour">
      <div className="stage">
        <section className="say">
          <h1 ref={title} tabIndex={-1}>
            {step.name}
          </h1>
          <div aria-live="polite">
            {scene ? step.text(scene) : state.step === 0 ? WHAT_COMES_NEXT : <Waiting failed={failed} onRetry={onRetry} />}
          </div>
          <div className="act">
            {state.step === 0 ? (
              <form onSubmit={takeCoverOff}>
                <label>
                  Your guess
                  <input autoComplete="off" maxLength={24} value={state.guess} onChange={(e) => set({ guess: e.target.value })} />
                </label>
                <button className="btn btn-main">Take the cover off</button>
              </form>
            ) : (
              scene && step.act?.(scene)
            )}
          </div>
        </section>

        <section className={`box ${state.step > 0 ? "open" : ""}`} aria-label="The machine">
          <div className="belt">{scene ? step.belt(scene) : <PlainTiles text={state.text} />}</div>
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

      <OwnSentence key={state.text} current={state.text} onUse={putIn} />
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
