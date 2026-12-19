"use client";

import type { LmEngineStation, TokenPiece } from "@glassbox/api-client";
import Link from "next/link";
import { type FormEvent, type ReactNode, useState } from "react";

import { EngineMachine } from "@/components/lm/engine/EngineMachine";
import { Gauges } from "@/components/lm/engine/Gauges";
import { PartDetail } from "@/components/lm/engine/PartDetail";
import { useEnginePlayback } from "@/components/lm/engine/useEnginePlayback";
import { TokenChips } from "@/components/lm/TokenChips";
import { useEngineRun } from "@/hooks/useEngineRun";

import { Panel } from "../Panel";
import { StationLayout } from "../StationLayout";

export const SPEEDS = { slow: 1200, normal: 600, fast: 250 } as const;
type Speed = keyof typeof SPEEDS;

const button =
  "rounded-lg px-3 py-1.5 text-xs ring-1 ring-white/10 hover:bg-white/5 disabled:opacity-40";

export function LmEngineView({
  data,
  narration,
}: {
  data: LmEngineStation;
  narration: ReactNode;
}) {
  const engine = useEngineRun();
  const run = engine.data ?? data.example;
  const [text, setText] = useState(
    data.example.prompt.map((t) => t.text).join(""),
  );
  const [temperature, setTemperature] = useState(data.example.temperature);
  const [count, setCount] = useState(Math.max(1, data.example.steps.length));
  const [speed, setSpeed] = useState<Speed>("normal");
  const playback = useEnginePlayback(run, SPEEDS[speed]);

  const step = run.steps[playback.step];
  const lastPart = step.parts.length - 1;
  const written: TokenPiece[] = run.steps.map((s) => ({
    id: s.picked.id,
    text: s.picked.text,
  }));
  const visible = [
    ...run.prompt,
    ...written.slice(0, playback.step + (playback.part === lastPart ? 1 : 0)),
  ];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim())
      engine.mutate({ text, max_new_tokens: count, temperature });
  };

  const scene = (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <form
          onSubmit={submit}
          className="space-y-3 rounded-2xl bg-zinc-900/60 p-4 ring-1 ring-white/10"
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="engine-text">
              The start of a story
            </label>
            <input
              id="engine-text"
              value={text}
              maxLength={200}
              onChange={(e) => setText(e.target.value)}
              className="min-w-0 flex-1 rounded-lg bg-black/30 px-3 py-2 text-sm text-zinc-100 ring-1 ring-white/10 focus:outline-none focus:ring-violet-400/60"
            />
            <button
              type="submit"
              disabled={engine.isPending}
              className="rounded-lg bg-violet-500/80 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-60"
            >
              {engine.isPending ? "Running…" : "Run the engine"}
            </button>
          </div>
          <div className="grid gap-3 text-xs text-zinc-400 sm:grid-cols-2">
            <label className="block">
              <span className="flex justify-between">
                <span>Temperature: how adventurous</span>
                <span className="tabular-nums text-zinc-200">
                  {temperature.toFixed(1)}
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.1}
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="mt-1 w-full accent-violet-400"
              />
            </label>
            <label className="block">
              <span className="flex justify-between">
                <span>Tokens to write</span>
                <span className="tabular-nums text-zinc-200">{count}</span>
              </span>
              <input
                type="range"
                min={1}
                max={40}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="mt-1 w-full accent-violet-400"
              />
            </label>
          </div>
          {engine.error && (
            <p role="alert" className="text-xs text-rose-200">
              {engine.error.message}
            </p>
          )}
        </form>

        <section
          aria-label="What it has written"
          className="rounded-2xl bg-zinc-900/60 p-4 ring-1 ring-white/10"
        >
          <p className="mb-2 text-xs text-zinc-400">
            Reading{" "}
            <span className="font-mono text-amber-100">
              token {step.position + 1}
            </span>{" "}
            to choose the next one. Click a written token to see how it was
            chosen.
          </p>
          <TokenChips
            tokens={visible}
            highlight={step.position}
            label="The prompt and the tokens written so far"
            onSelect={(i) =>
              i >= run.prompt.length &&
              playback.seek(i - run.prompt.length, lastPart)
            }
          />
          <p className="mt-2 text-[11px] text-zinc-500">
            {run.truncated &&
              "The start of your text was left out: the engine reads at most 64 tokens. "}
            {run.stopped === "end_of_story" &&
              "The model chose to end the story. "}
            {run.run_id && (
              <Link
                href={`/runs/${run.run_id}`}
                className="text-violet-300 underline underline-offset-2"
              >
                Open this run in the run viewer
              </Link>
            )}
          </p>
        </section>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl bg-zinc-900/60 p-4 ring-1 ring-white/10">
          <EngineMachine
            step={step}
            active={playback.part}
            onSelect={(part) => playback.seek(playback.step, part)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={playback.prev}
              className={button}
              aria-label="Previous part"
            >
              ◀ Back
            </button>
            {playback.playing ? (
              <button
                type="button"
                onClick={playback.pause}
                className={`${button} text-amber-100`}
              >
                Pause
              </button>
            ) : (
              <button
                type="button"
                onClick={playback.play}
                className={`${button} text-violet-100`}
              >
                Play
              </button>
            )}
            <button
              type="button"
              onClick={playback.next}
              className={button}
              aria-label="Next part"
            >
              Next ▶
            </button>
            <span
              className="ml-auto flex gap-1"
              role="group"
              aria-label="Speed"
            >
              {(Object.keys(SPEEDS) as Speed[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  aria-pressed={speed === s}
                  className={`${button} aria-pressed:bg-violet-500/15 aria-pressed:ring-violet-400/40`}
                >
                  {s}
                </button>
              ))}
            </span>
          </div>
          <Gauges run={run} step={playback.step} part={playback.part} />
        </div>

        <div className="lg:sticky lg:top-20">
          <PartDetail run={run} step={playback.step} part={playback.part} />
        </div>
      </div>
    </div>
  );

  return (
    <StationLayout scene={scene} narration={narration} wide>
      <Panel
        title="Inside the engine"
        note={`Every part, its shape, and how many of the ${data.weights.toLocaleString("en-US")} weights it holds.`}
      >
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-zinc-500">
            <tr>
              <th className="py-1 font-normal">Part</th>
              <th className="py-1 font-normal">Shape</th>
              <th className="py-1 text-right font-normal">Weights</th>
            </tr>
          </thead>
          <tbody className="text-zinc-300">
            {data.parts.map((p) => (
              <tr key={p.key} className="border-t border-white/5">
                <td className="py-1 pr-3">{p.title}</td>
                <td className="py-1 pr-3 text-xs text-zinc-400">{p.shape}</td>
                <td className="py-1 text-right tabular-nums">
                  {p.weights ? p.weights.toLocaleString("en-US") : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </StationLayout>
  );
}
