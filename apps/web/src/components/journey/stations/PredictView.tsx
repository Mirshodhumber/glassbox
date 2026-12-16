"use client";

import type { HousePriceInput, Prediction, PredictStation } from "@glassbox/api-client";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";

import { ContributionBars } from "@/components/charts/ContributionBars";
import { api } from "@/lib/api";
import { formatMoney, formatNumber } from "@/lib/format";

import { ScenePlaceholder } from "@/components/scene/Scene3D";

import { Panel } from "../Panel";
import { StationLayout } from "../StationLayout";

async function predict(input: HousePriceInput): Promise<Prediction> {
  const { data, error } = await api.POST("/api/v1/predict/house-prices", { body: input });
  if (!data) throw new Error((error as { detail?: string } | undefined)?.detail ?? "Prediction failed.");
  return data;
}

export function PredictView({ data, narration }: { data: PredictStation; narration: ReactNode }) {
  const [selected, setSelected] = useState(data.examples[0]?.slug ?? "");
  const [values, setValues] = useState<Record<string, number>>(data.examples[0]?.features ?? {});
  const mutation = useMutation({ mutationFn: predict });
  const { mutate } = mutation;

  // Re-predict shortly after the inputs stop changing.
  useEffect(() => {
    const timer = setTimeout(() => mutate(values as HousePriceInput), 150);
    return () => clearTimeout(timer);
  }, [values, mutate]);

  const result = mutation.data;

  return (
    <StationLayout scene={<ScenePlaceholder />} narration={narration}>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <Panel title="Describe a neighbourhood" note="Start from an example, then move any slider. Ranges match the cleaned data.">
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
        <div className="mt-5 space-y-4">
          {data.ranges.map((range) => {
            const value = values[range.name] ?? range.min;
            const step = (range.max - range.min) / 200;
            return (
              <label key={range.name} className="block text-xs">
                <span className="flex items-baseline justify-between gap-3 text-zinc-400">
                  <span>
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
                  className="mt-1.5 w-full accent-violet-400"
                />
              </label>
            );
          })}
        </div>
      </Panel>

      <Panel title="The model's answer" note="Median home value in 1990 dollars, built up feature by feature.">
        {mutation.isError && (
          <p role="alert" className="text-sm text-rose-300">
            {mutation.error.message.includes("fetch") ? "Can't reach the Glassbox API." : mutation.error.message}
          </p>
        )}
        {result ? (
          <div aria-live="polite">
            <p className="text-4xl font-semibold tabular-nums text-emerald-300">{formatMoney(result.price)}</p>
            <p className="mt-1 mb-5 text-xs text-zinc-500">
              An all-average neighbourhood would be {formatMoney(result.baseline)}. Then:
            </p>
            <ContributionBars contributions={Object.entries(result.contributions).map(([feature, value]) => ({ feature, value }))} />
            <p className="mt-5 text-xs leading-relaxed text-zinc-500">
              The bars always add up: {formatMoney(result.baseline)} plus every bar equals {formatMoney(result.price)}. That&apos;s
              what makes a linear model easy to explain — and also what limits it.
            </p>
          </div>
        ) : (
          !mutation.isError && <p className="text-sm text-zinc-500">Pricing…</p>
        )}
      </Panel>
    </div>
    </StationLayout>
  );
}
