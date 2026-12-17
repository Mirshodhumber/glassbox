"use client";

import type { Span } from "@glassbox/api-client";
import { useState } from "react";

import { api } from "@/lib/api";
import { type Checkpoint, checkpointsFromSpans } from "@/lib/scene";

import { useRunStream } from "./useRunStream";

export type LiveTraining = {
  status: "idle" | "starting" | "streaming" | "done" | "error";
  /** The run being followed, once the API has accepted it. */
  runId: string | null;
  learningRate: number | null;
  spans: Span[];
  checkpoints: Checkpoint[];
  latest: Checkpoint | null;
  /** Set when the run stopped because its error exploded. */
  diverged: { epochs: number } | null;
  r2: number | null;
  error: string | null;
  start: (learningRate: number) => Promise<void>;
  reset: () => void;
};

/** Start a real training run and follow the model it builds, checkpoint by checkpoint. */
export function useLiveTraining(epochs: number): LiveTraining {
  const [runId, setRunId] = useState<string | null>(null);
  const [learningRate, setLearningRate] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const { run, spans, status } = useRunStream(runId);

  async function start(rate: number) {
    setStarting(true);
    setStartError(null);
    setRunId(null);
    setLearningRate(rate);
    try {
      const { data, error, response } = await api.POST("/api/v1/runs", {
        body: { pipeline: "house-prices", params: { epochs, learning_rate: rate, pace_ms: 40 } },
      });
      if (data) setRunId(data.run_id);
      else if (response.status === 429) setStartError("A few runs are already going. Try again in a moment.");
      else setStartError((error as { detail?: string } | undefined)?.detail ?? "The run could not start.");
    } catch {
      setStartError("Can't reach the Glassbox API right now, so a live run can't start.");
    } finally {
      setStarting(false);
    }
  }

  function reset() {
    setRunId(null);
    setLearningRate(null);
    setStartError(null);
  }

  const checkpoints = checkpointsFromSpans(spans);
  const result = (run?.result ?? null) as { diverged?: boolean; epochs_completed?: number; r2?: number } | null;
  const failed = startError !== null || status === "error" || run?.status === "error";

  return {
    status: starting ? "starting" : failed ? "error" : status === "idle" && learningRate === null ? "idle" : status === "idle" ? "starting" : status,
    runId,
    learningRate,
    spans,
    checkpoints,
    latest: checkpoints.at(-1) ?? null,
    diverged: result?.diverged ? { epochs: result.epochs_completed ?? checkpoints.at(-1)?.epoch ?? 0 } : null,
    r2: typeof result?.r2 === "number" ? result.r2 : null,
    error: startError ?? (failed ? "The live run stopped unexpectedly. Try again." : null),
    start,
    reset,
  };
}
