"use client";

import type { Span } from "@glassbox/api-client";
import Link from "next/link";
import { useState } from "react";

import { TraceViewer } from "@/components/trace/TraceViewer";
import { useRunStream } from "@/hooks/useRunStream";
import { api } from "@/lib/api";
import { lossCurve, predictionInsight } from "@/lib/insights";
import { UNREACHABLE } from "@/lib/journeys";

import { LossChart } from "./LossChart";
import { PredictionCard } from "./PredictionCard";

const LEARNING_RATES = [0.01, 0.05, 0.1, 0.3];

function exampleTitle(spans: Span[]): string | undefined {
  const title = spans.find((s) => s.name === "predict_example")?.attributes.example;
  return typeof title === "string" ? title.toLowerCase() : undefined;
}

/** Start a real training run on the API and watch every step stream in. */
export function LiveRun() {
  const [epochs, setEpochs] = useState(150);
  const [learningRate, setLearningRate] = useState(0.1);
  const [runId, setRunId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const { run, spans, status } = useRunStream(runId);
  const busy = starting || status === "streaming";

  async function start() {
    setStarting(true);
    setStartError(null);
    try {
      const { data, error } = await api.POST("/api/v1/runs", {
        body: { pipeline: "house-prices", params: { epochs, learning_rate: learningRate, pace_ms: 60 } },
      });
      if (data) setRunId(data.run_id);
      else setStartError((error as { detail?: string } | undefined)?.detail ?? "The run could not start.");
    } catch {
      setStartError(UNREACHABLE);
    } finally {
      setStarting(false);
    }
  }

  const result = run?.result as { r2?: number; mae?: number } | null | undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-6 bg-pane p-5">
        <label className="flex flex-col gap-2 text-xs text-soft">
          <span>
            Epochs <span className="tabular-nums text-ink">{epochs}</span>
          </span>
          <input
            type="range"
            min={10}
            max={300}
            step={10}
            value={epochs}
            disabled={busy}
            onChange={(e) => setEpochs(Number(e.target.value))}
            className="w-44"
          />
        </label>
        <label className="flex flex-col gap-2 text-xs text-soft">
          Learning rate
          <select
            value={learningRate}
            disabled={busy}
            onChange={(e) => setLearningRate(Number(e.target.value))}
            className="rounded-md bg-tile text-tile-ink px-3 py-1.5 text-sm ring-2 ring-edge"
          >
            {LEARNING_RATES.map((rate) => (
              <option key={rate} value={rate}>
                {rate}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={start}
          disabled={busy}
          className="btn btn-main disabled:cursor-not-allowed"
        >
          {busy ? "Training…" : runId ? "Train again" : "Train the model"}
        </button>
        {status === "done" && result?.r2 !== undefined && (
          <p className="text-sm text-soft">
            Explains <span className="font-semibold text-ink">{Math.round(result.r2 * 100)}%</span> of price
            differences in neighbourhoods it never saw.
          </p>
        )}
        {(startError || status === "error") && (
          <p role="alert" className="text-sm text-look">
            {startError ?? "Lost the live connection to the API."}
          </p>
        )}
      </div>

      <TraceViewer run={run} spans={spans} />
      {runId && (
        <p className="-mt-3 text-right text-xs">
          <Link href={`/runs/${runId}`} className="text-ink hover:underline">
            Open this run in the flow viewer
          </Link>
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <LossChart points={lossCurve(spans)} total={Number(run?.params.epochs ?? epochs)} />
        <PredictionCard insight={predictionInsight(spans)} title={exampleTitle(spans)} />
      </div>
    </div>
  );
}
