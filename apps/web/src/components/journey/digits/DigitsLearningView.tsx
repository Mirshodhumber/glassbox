"use client";

import type { DigitsTrainStation, TrainCheckpoint } from "@glassbox/api-client";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { WeightGrid, weightScale } from "@/components/digits/WeightGrid";
import { LossChart } from "@/components/run/LossChart";
import { useDigitsTraining } from "@/hooks/useDigitsTraining";

import { Panel, Stat } from "../Panel";
import { StationLayout } from "../StationLayout";
import { percent } from "./shared";

const RATES = [
  { rate: 0.05, label: "Small steps", hint: "slow but steady" },
  { rate: 0.3, label: "The default", hint: "what the reference used" },
  { rate: 1, label: "Too big", hint: "watch the filters die" },
];

const TONE = { ok: "text-emerald-200 bg-emerald-400/10 ring-emerald-400/20", warn: "text-amber-100 bg-amber-300/10 ring-amber-300/20", error: "text-rose-200 bg-rose-500/10 ring-rose-400/20" };

function Filters({ filters, scale }: { filters: number[][]; scale: number }) {
  return (
    <div className="grid grid-cols-4 gap-2.5">
      {filters.map((weights, i) => (
        <WeightGrid key={i} weights={weights} scale={scale} label={`Filter ${i + 1}`} className="w-full" />
      ))}
    </div>
  );
}

const lossPoints = (checkpoints: TrainCheckpoint[]) => checkpoints.map((c) => ({ at: c.step, loss: c.train_loss, val: c.test_loss }));

export function DigitsLearningView({ data, narration }: { data: DigitsTrainStation; narration: ReactNode }) {
  const [index, setIndex] = useState(data.checkpoints.length);
  const live = useDigitsTraining(data.epochs);
  const isLive = live.status !== "idle";
  const total = data.epochs * data.batches_per_epoch;

  const reference = index === 0 ? null : data.checkpoints[index - 1];
  const shown = isLive ? (live.checkpoints.at(-1) ?? null) : reference;
  const filters = shown?.filters.length ? shown.filters : data.initial_filters;
  const scale = weightScale(isLive ? filters : [...data.initial_filters, ...data.checkpoints.flatMap((c) => c.filters)]);
  const when = shown ? `after ${shown.step.toLocaleString("en-US")} batches (epoch ${shown.epoch})` : "before training: random";

  const controls = (
    <div className="space-y-3">
      {!isLive && (
        <label className="block text-xs text-zinc-400">
          <span className="flex justify-between gap-3">
            <span>Scrub through the reference run</span>
            <span className="tabular-nums text-zinc-300">{index === 0 ? "start" : `checkpoint ${index} of ${data.checkpoints.length}`}</span>
          </span>
          <input
            type="range"
            min={0}
            max={data.checkpoints.length}
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
            className="mt-2 w-full accent-violet-400"
            aria-valuetext={when}
          />
        </label>
      )}
      <div>
        <p className="text-xs text-zinc-400">Train it yourself, live: pick a step size (learning rate).</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {RATES.map(({ rate, label, hint }) => (
            <button
              key={rate}
              type="button"
              disabled={live.status === "starting" || live.status === "streaming"}
              onClick={() => void live.start(rate)}
              aria-pressed={live.learningRate === rate}
              className="rounded-lg px-3 py-1.5 text-left text-xs ring-1 ring-white/10 hover:bg-white/5 disabled:opacity-50 aria-pressed:bg-violet-500/15 aria-pressed:ring-violet-400/40"
            >
              <span className="block font-medium text-zinc-100">
                {label} <span className="font-mono text-zinc-400">{rate}</span>
              </span>
              <span className="text-zinc-500">{hint}</span>
            </button>
          ))}
          {isLive && live.status !== "streaming" && live.status !== "starting" && (
            <button type="button" onClick={live.reset} className="rounded-lg px-3 py-1.5 text-xs text-zinc-300 ring-1 ring-white/10 hover:bg-white/5">
              Back to the reference
            </button>
          )}
        </div>
      </div>
      <p aria-live="polite" className="text-xs">
        {live.status === "starting" && <span className="text-zinc-400">Starting a run…</span>}
        {live.status === "streaming" && (
          <span className="text-sky-200">
            Training live at {live.learningRate}: {live.checkpoints.length ? `${live.checkpoints.length} checkpoints so far` : "first batches…"}
          </span>
        )}
        {live.error && <span className="text-rose-200">{live.error}</span>}
      </p>
      {live.outcome && (
        <p className={`rounded-lg px-3 py-2 text-xs leading-relaxed ring-1 ${TONE[live.outcome.tone]}`}>
          {live.outcome.text}{" "}
          {live.runId && (
            <Link href={`/runs/${live.runId}`} className="underline underline-offset-2">
              Open the run
            </Link>
          )}
        </p>
      )}
    </div>
  );

  const scene = (
    <figure className="rounded-2xl bg-zinc-900/60 p-4 ring-1 ring-white/10">
      <div className="flex items-baseline justify-between gap-3 px-1 pb-3">
        <p className="text-sm font-medium text-zinc-200">The 8 filters, {when}</p>
        <p className="text-sm tabular-nums text-violet-200">{shown ? `${percent(shown.accuracy)} right` : `${percent(data.initial_accuracy)} right, untrained`}</p>
      </div>
      <Filters filters={filters} scale={scale} />
      <div className="mt-4 px-1">{controls}</div>
      <figcaption className="mt-3 px-1 text-xs leading-relaxed text-zinc-500">
        Each square is one weight: violet rewards ink under it, cyan punishes it. They start as random noise; backpropagation shapes them into the stroke detectors the
        network needs. Accuracy is measured on the unseen test digits at each checkpoint.
      </figcaption>
    </figure>
  );

  const points = isLive ? lossPoints(live.checkpoints) : lossPoints(data.checkpoints).slice(0, index);
  return (
    <StationLayout scene={scene} narration={narration}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Batch size" value={String(data.batch_size)} hint="images per weight update" />
          <Stat label="Batches per epoch" value={String(data.batches_per_epoch)} hint="one pass over the training images" />
          <Stat label="Epochs" value={String(data.epochs)} hint={`${total.toLocaleString("en-US")} updates in all`} />
          <Stat label="Learning rate" value={String(data.learning_rate)} hint="size of each step" />
        </dl>
        <div className="grid gap-6 md:grid-cols-2">
          <LossChart
            points={points}
            total={total}
            unit="batch"
            empty="before the first batch"
            caption="Cross-entropy loss: low when the network gives the right digit a high probability. Solid: the batches just seen. Dashed: the unseen test digits."
          />
          <Panel title="Test accuracy at each checkpoint" note="Share of the unseen test digits read correctly. Guessing gets 10%.">
            <ol className="space-y-1.5">
              {(isLive ? live.checkpoints : data.checkpoints).map((c) => (
                <li key={c.step} className="flex items-center gap-3 text-xs">
                  <span className="w-20 shrink-0 tabular-nums text-zinc-500">batch {c.step.toLocaleString("en-US")}</span>
                  <span className="h-2 flex-1 rounded-full bg-white/5">
                    <span aria-hidden className="block h-2 rounded-full bg-violet-400/80" style={{ width: `${c.accuracy * 100}%` }} />
                  </span>
                  <span className="w-12 text-right tabular-nums text-zinc-300">{percent(c.accuracy)}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </StationLayout>
  );
}
