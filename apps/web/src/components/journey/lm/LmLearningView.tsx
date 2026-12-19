"use client";

import type { LmLearningStation } from "@glassbox/api-client";
import { type ReactNode, useState } from "react";

import { LossChart } from "@/components/run/LossChart";

import { Panel, Stat } from "../Panel";
import { StationLayout } from "../StationLayout";

const count = (n: number) => n.toLocaleString("en-US");

export function LmLearningView({ data, narration }: { data: LmLearningStation; narration: ReactNode }) {
  const [index, setIndex] = useState(data.checkpoints.length - 1);
  const checkpoint = data.checkpoints[index];
  const validation = new Map(data.checkpoints.map((c) => [c.step, c.validation_loss]));
  const points = data.curve.map((p) => ({ at: p.step, loss: p.train_loss, val: validation.get(p.step) }));
  const minutes = Math.round(data.seconds / 60);

  const scene = (
    <figure className="space-y-4 rounded-2xl bg-zinc-900/60 p-5 ring-1 ring-white/10">
      <label className="block text-xs text-zinc-400">
        <span className="flex justify-between gap-3">
          <span>Scrub through training</span>
          <span className="tabular-nums text-zinc-300">
            {checkpoint.step === 0 ? "before training" : `after ${count(checkpoint.step)} steps`}
          </span>
        </span>
        <input
          type="range"
          min={0}
          max={data.checkpoints.length - 1}
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
          className="mt-2 w-full accent-violet-400"
          aria-valuetext={`checkpoint at step ${checkpoint.step}`}
        />
      </label>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-zinc-200">What it writes, always taking its top choice</p>
        <p className="text-sm tabular-nums text-violet-200">
          loss {checkpoint.validation_loss.toFixed(2)} <span className="text-zinc-500">on held-out stories</span>
        </p>
      </div>
      <ol className="space-y-2">
        {checkpoint.samples.map((s) => (
          <li key={s.prompt} className="rounded-xl bg-black/20 p-3 text-[15px] leading-relaxed ring-1 ring-white/5">
            <span className="text-zinc-400">{s.prompt}</span>
            <span className="text-violet-100">{s.text || <em className="text-zinc-500"> (ends the story)</em>}</span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-zinc-500">
        A loss of {data.uniform_loss.toFixed(2)} means guessing all {count(1024)} tokens equally. The model ends at{" "}
        {data.final_validation_loss.toFixed(2)}.
      </p>
    </figure>
  );

  return (
    <StationLayout scene={scene} narration={narration}>
      <LossChart
        points={points}
        total={data.settings.steps}
        unit="batch"
        dots={false}
        caption="Solid: the training loss, averaged every 10 steps. Dashed: the loss on held-out stories at each checkpoint."
      />
      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Weights" value={count(data.weights)} />
        <Stat label="Steps" value={count(data.settings.steps)} hint={`${data.settings.batch} windows of ${data.settings.context} tokens each`} />
        <Stat label="Tokens read" value={`${(data.tokens_seen / 1e6).toFixed(1)}M`} hint={`${(data.tokens_seen / data.training_tokens).toFixed(1)} passes over the stories`} />
        <Stat label="Training time" value={`${minutes} min`} hint="on a laptop, in NumPy" />
      </dl>
      <Panel className="mt-6" title="Every checkpoint" note="The loss on stories it trained on, and on the 400 it never saw. Close together means it learned language, not the stories by heart.">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-zinc-500">
            <tr>
              <th className="py-1 font-normal">Step</th>
              <th className="py-1 font-normal">Training stories</th>
              <th className="py-1 font-normal">Held-out stories</th>
            </tr>
          </thead>
          <tbody className="tabular-nums text-zinc-300">
            {data.checkpoints.map((c) => (
              <tr key={c.step} className="border-t border-white/5">
                <td className="py-1">{count(c.step)}</td>
                <td className="py-1">{c.train_loss.toFixed(3)}</td>
                <td className="py-1">{c.validation_loss.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </StationLayout>
  );
}
