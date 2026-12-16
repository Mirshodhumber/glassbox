"use client";

import type { HousePriceInput, Prediction, PredictStation } from "@glassbox/api-client";
import { useMutation } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";

import { ContributionBars } from "@/components/charts/ContributionBars";
import { Scene3D } from "@/components/scene/Scene3D";
import { PredictScene } from "@/components/scene/scenes";
import { api } from "@/lib/api";
import { describePredict } from "@/lib/describe";
import { formatMoney, formatNumber } from "@/lib/format";

import { Panel } from "../Panel";
import { StationLayout } from "../StationLayout";

async function predict(input: HousePriceInput): Promise<Prediction> {
  const { data, error } = await api.POST("/api/v1/predict/house-prices", { body: input });
  if (!data) throw new Error((error as { detail?: string } | undefined)?.detail ?? "Prediction failed.");
  return data;
}

type Answer = { price: number; baseline: number; contributions: Record<string, number> };

export function PredictView({ data, narration }: { data: PredictStation; narration: ReactNode }) {
  const first = data.examples[0];
  const [selected, setSelected] = useState(first?.slug ?? "");
  const [values, setValues] = useState<Record<string, number>>(first?.features ?? {});
  const mutation = useMutation({ mutationFn: predict });
  const { mutate } = mutation;

  // Re-predict shortly after the inputs stop changing.
  useEffect(() => {
    const timer = setTimeout(() => mutate(values as HousePriceInput), 150);
    return () => clearTimeout(timer);
  }, [values, mutate]);

  // Until the API answers, show the first example's stored answer, from the same model.
  const answer: Answer | null =
    mutation.data ?? (first ? { price: first.price, baseline: data.baseline, contributions: first.contributions } : null);
  // Keep the tower in the sliders' order, so blocks don't swap places while you drag.
  const ordered = answer
    ? Object.fromEntries(data.ranges.filter((r) => r.name in answer.contributions).map((r) => [r.name, answer.contributions[r.name]]))
    : {};

  const controls = (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {data.examples.map((example) => (
          <button
            key={example.slug}
            type="button"
            aria-pressed={selected === example.slug}
            onClick={() => {
              setSelected(example.slug);
              setValues(example.features);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs ring-1 transition ${
              selected === example.slug ? "bg-violet-500/20 text-violet-200 ring-violet-400/40" : "text-zinc-300 ring-white/10 hover:bg-white/5"
            }`}
          >
            {example.title}
          </button>
        ))}
      </div>
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {data.ranges.map((range) => {
          const value = values[range.name] ?? range.min;
          const step = (range.max - range.min) / 200;
          return (
            <label key={range.name} className="block text-xs">
              <span className="flex items-baseline justify-between gap-3 text-zinc-400">
                <span className="truncate">
                  {range.label} <span className="text-zinc-600">· {range.unit}</span>
                </span>
                <span className="tabular-nums text-zinc-200">{formatNumber(value)}</span>
              </span>
              <input
                type="range"
                min={range.min}
                max={range.max}
                step={step}
                value={value}
                onChange={(e) => {
                  setSelected("");
                  setValues((v) => ({ ...v, [range.name]: Number(e.target.value) }));
                }}
                className="mt-1 w-full accent-violet-400"
              />
            </label>
          );
        })}
      </div>
      {mutation.isError && (
        <p role="alert" className="text-xs text-rose-300">
          {mutation.error.message.includes("fetch") ? "Can't reach the Glassbox API, so the price can't update." : mutation.error.message}
        </p>
      )}
    </div>
  );

  const bars = answer ? Object.entries(answer.contributions).map(([feature, value]) => ({ feature, value })) : [];

  const scene = (
    <Scene3D
      label="How the price is built"
      description={answer ? describePredict(answer.baseline, answer.contributions, answer.price) : "Pricing…"}
      fallback={answer ? <ContributionBars contributions={bars} /> : null}
      controls={controls}
      scene={(view) =>
        answer ? <PredictScene baseline={answer.baseline} contributions={ordered} price={answer.price} view={view} /> : null
      }
    />
  );

  return (
    <StationLayout scene={scene} narration={narration}>
      <Panel title="The model's answer" note="Median home value in 1990 dollars, built up feature by feature.">
        {answer ? (
          <div aria-live="polite">
            <p className="text-4xl font-semibold tabular-nums text-emerald-300">{formatMoney(answer.price)}</p>
            <p className="mt-1 mb-5 text-xs text-zinc-500">
              An all-average neighbourhood would be {formatMoney(answer.baseline)}. Then:
            </p>
            <ContributionBars contributions={bars} />
            <p className="mt-5 text-xs leading-relaxed text-zinc-500">
              The bars always add up: {formatMoney(answer.baseline)} plus every bar equals {formatMoney(answer.price)}.
              That&apos;s what makes a linear model easy to explain — and also what limits it.
            </p>
          </div>
        ) : (
          <p className="text-sm text-zinc-500">Pricing…</p>
        )}
      </Panel>
    </StationLayout>
  );
}
