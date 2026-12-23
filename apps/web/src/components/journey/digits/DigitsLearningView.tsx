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
  { rate: 0.3, label: "The default", hint: "what this one used" },
  { rate: 1, label: "Too big", hint: "watch it break" },
];

const TONE = { ok: "border-edge", warn: "border-look", error: "border-look" };

function Filters({ filters, scale }: { filters: number[][]; scale: number }) {
  return (
    <div className="grid grid-cols-4 gap-2.5">
      {filters.map((weights, i) => (
        <WeightGrid key={i} weights={weights} scale={scale} label={`Pattern ${i + 1}`} className="w-full" />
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
  const when = shown ? `after ${shown.step.toLocaleString("en-US")} rounds of 32 pictures` : "before learning: random";

  const controls = (
    <div className="space-y-3">
      {!isLive && (
        <label className="block text-xs text-soft">
          <span className="flex justify-between gap-3">
            <span>Move through its training</span>
            <span className="tabular-nums text-ink">{index === 0 ? "start" : `moment ${index} of ${data.checkpoints.length}`}</span>
          </span>
          <input
            type="range"
            min={0}
            max={data.checkpoints.length}
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
            className="mt-2 w-full"
            aria-valuetext={when}
          />
        </label>
      )}
      <div>
        <p className="text-xs text-soft">Train it yourself, live. How big should each step be?</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {RATES.map(({ rate, label, hint }) => (
            <button
              key={rate}
              type="button"
              disabled={live.status === "starting" || live.status === "streaming"}
              onClick={() => void live.start(rate)}
              aria-pressed={live.learningRate === rate}
              className="chip"
            >
              <span className="block font-medium text-ink">
                {label} <span className="font-normal text-soft">{rate}</span>
              </span>
              <span className="text-soft">{hint}</span>
            </button>
          ))}
          {isLive && live.status !== "streaming" && live.status !== "starting" && (
            <button type="button" onClick={live.reset} className="chip">
              Back to the first one
            </button>
          )}
        </div>
      </div>
      <p aria-live="polite" className="text-xs">
        {live.status === "starting" && <span className="text-soft">Starting a run…</span>}
        {live.status === "streaming" && (
          <span className="text-ink">
            Training live at {live.learningRate}: {live.checkpoints.length ? `${live.checkpoints.length} moments so far` : "first rounds…"}
          </span>
        )}
        {live.error && <span className="text-look">{live.error}</span>}
      </p>
      {live.outcome && (
        <p className={`border-2 bg-tile px-3 py-2 text-xs leading-relaxed ${TONE[live.outcome.tone]}`}>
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
    <figure className="border-4 border-edge bg-pane p-4">
      <div className="flex items-baseline justify-between gap-3 px-1 pb-3">
        <p className="font-semibold">The 8 patterns, {when}</p>
        <p className="text-sm tabular-nums text-ink">{shown ? `${percent(shown.accuracy)} right` : `${percent(data.initial_accuracy)} right, untrained`}</p>
      </div>
      <Filters filters={filters} scale={scale} />
      <div className="mt-4 px-1">{controls}</div>
      <figcaption className="mt-3 px-1 text-xs leading-relaxed text-soft">
        Each square is one of its numbers: green likes ink there, pink doesn&apos;t. They start as random noise and turn into the shapes it looks for. The score is
        measured on digits it never trained on.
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
                  <span className="w-20 shrink-0 tabular-nums text-soft">batch {c.step.toLocaleString("en-US")}</span>
                  <span className="h-2 flex-1 bg-ground">
                    <span aria-hidden className="block h-2 bg-edge" style={{ width: `${c.accuracy * 100}%` }} />
                  </span>
                  <span className="w-12 text-right tabular-nums text-ink">{percent(c.accuracy)}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </StationLayout>
  );
}
