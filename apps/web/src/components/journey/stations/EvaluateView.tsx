"use client";

import type { EvaluateStation } from "@glassbox/api-client";
import type { ReactNode } from "react";

import { HistogramChart } from "@/components/charts/HistogramChart";
import { ScatterChart } from "@/components/charts/ScatterChart";
import { Scene3D } from "@/components/scene/Scene3D";
import { EvaluateScene } from "@/components/scene/scenes";
import { describeEvaluate } from "@/lib/describe";
import { formatCompactMoney, formatMoney } from "@/lib/format";

import { Panel } from "../Panel";
import { StationLayout } from "../StationLayout";

function Scorecard({ title, mae, rmse, r2, highlight }: { title: string; mae: number; rmse: number; r2: number; highlight?: boolean }) {
  return (
    <div className={`rounded-2xl p-5 ring-1 ${highlight ? "bg-violet-500/10 ring-violet-400/30" : "bg-zinc-900/60 ring-white/10"}`}>
      <p className="text-sm font-medium text-zinc-200">{title}</p>
      <dl className="mt-4 grid grid-cols-3 gap-3 text-xs">
        <div>
          <dt className="text-zinc-500">Typical miss</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-zinc-100">{formatMoney(mae)}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Big-miss weighted</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-zinc-100">{formatMoney(rmse)}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Explained</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-zinc-100">{Math.max(0, Math.round(r2 * 100))}%</dd>
        </div>
      </dl>
    </div>
  );
}

export function EvaluateView({ data, narration }: { data: EvaluateStation; narration: ReactNode }) {
  const better = 1 - data.model.mae / data.baseline.mae;
  const target = "median_house_value";
  const scored = data.rows.map((r) => ({ median_house_value: r[target], predicted: r.predicted }));
  const scene = (
    <Scene3D
      label="Every test neighbourhood: real price and the model's guess"
      description={`${describeEvaluate(scored)} Green sticks are near misses; red ones are the biggest.`}
      fallback={
        <ScatterChart
          points={scored.map((r) => ({ x: r.median_house_value, y: r.predicted }))}
          xLabel="Actual price"
          yLabel="Predicted price"
          label="Predicted against actual price for the sampled test neighbourhoods"
          formatX={formatCompactMoney}
          formatY={formatCompactMoney}
          diagonal
        />
      }
      scene={(view) => <EvaluateScene rows={data.rows} x="median_income" z="latitude" target={target} view={view} />}
    />
  );
  return (
    <StationLayout scene={scene} narration={narration}>
    <div className="space-y-6">
      <p className="max-w-3xl text-sm leading-relaxed text-zinc-400">
        Scored on <span className="text-zinc-200">{data.test_rows.toLocaleString("en-US")}</span> neighbourhoods it never
        saw while training. The model&apos;s typical miss is{" "}
        <span className="text-zinc-200">{Math.round(better * 100)}% smaller</span> than just guessing the average price.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <Scorecard title="The model" {...data.model} highlight />
        <Scorecard title="No model: always guess the average" {...data.baseline} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Predicted against actual" note="A perfect model puts every dot on the dashed line. Dots below it are underestimates.">
          <ScatterChart
            points={data.predicted_vs_actual}
            xLabel="Actual price"
            yLabel="Predicted price"
            label="Predicted against actual price on the test set"
            formatX={formatCompactMoney}
            formatY={formatCompactMoney}
            diagonal
          />
        </Panel>
        <Panel
          title="How far off, how often"
          note="Predicted minus actual price. Centred near zero means no overall bias; the long tails are the neighbourhoods a straight line can't capture."
        >
          <HistogramChart histogram={data.residuals} label="Distribution of prediction errors" format={formatCompactMoney} height={150} />
        </Panel>
      </div>
    </div>
    </StationLayout>
  );
}
