"use client";

import type { Run, Span, TrainCheckpoint } from "@glassbox/api-client";
import { useState } from "react";

import { api } from "@/lib/api";
import { checkpointsFromSpans, digitRunOutcome, type Outcome } from "@/lib/digits";

import { useRunStream } from "./useRunStream";

export type DigitsTraining = {
  status: "idle" | "starting" | "streaming" | "done" | "error";
  runId: string | null;
  learningRate: number | null;
  run: Run | null;
  spans: Span[];
  checkpoints: TrainCheckpoint[];
  /** How the run ended, in a sentence, once it has. */
  outcome: Outcome | null;
  error: string | null;
  start: (learningRate: number) => Promise<void>;
  reset: () => void;
};

/** Train the digits network for real and follow it checkpoint by checkpoint. */
export function useDigitsTraining(epochs: number): DigitsTraining {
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
        body: { pipeline: "digits", params: { epochs, learning_rate: rate, pace_ms: 120 } },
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

  const failed = startError !== null || status === "error" || run?.status === "error";
  const waiting = status === "idle" && learningRate !== null;
  return {
    status: starting ? "starting" : failed ? "error" : waiting ? "starting" : status,
    runId,
    learningRate,
    run,
    spans,
    checkpoints: checkpointsFromSpans(spans),
    outcome: digitRunOutcome(run),
    error: startError ?? (failed ? "The live run stopped unexpectedly. Try again." : null),
    start,
    reset,
  };
}
