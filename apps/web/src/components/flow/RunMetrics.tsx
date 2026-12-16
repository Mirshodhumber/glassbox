"use client";

import type { Metric, Run, Span } from "@glassbox/api-client";
import { useQuery } from "@tanstack/react-query";

import { Panel } from "@/components/journey/Panel";
import { LossChart } from "@/components/run/LossChart";
import { api } from "@/lib/api";
import { lossCurve } from "@/lib/insights";

type LossPoint = { epoch: number; loss: number; val?: number };

function fromMetrics(metrics: Metric[]): LossPoint[] {
  const byStep = new Map<number, LossPoint>();
  for (const m of metrics) {
    const point = byStep.get(m.step) ?? { epoch: m.step, loss: Number.NaN };
    if (m.name === "train_loss") point.loss = m.value;
    if (m.name === "val_loss") point.val = m.value;
    byStep.set(m.step, point);
  }
  return [...byStep.values()].filter((p) => Number.isFinite(p.loss)).sort((a, b) => a.epoch - b.epoch);
}

/** The run's loss at every step it recorded, once it has finished; its checkpoints while it runs. */
export function RunMetrics({ run, spans, live }: { run: Run; spans: Span[]; live: boolean }) {
  const metrics = useQuery({
    queryKey: ["metrics", run.id, run.status],
    enabled: !live && run.status !== "running",
    queryFn: async () => (await api.GET("/api/v1/runs/{run_id}/metrics", { params: { path: { run_id: run.id } } })).data ?? [],
  });
  const stored = fromMetrics(metrics.data ?? []);
  const points = stored.length ? stored : lossCurve(spans);
  if (!points.length) return null;
  const planned = typeof run.params.epochs === "number" ? run.params.epochs : 0;
  const total = Math.max(planned, points.at(-1)?.epoch ?? 1);
  return (
    <Panel
      title="Loss at every epoch"
      note={stored.length ? "Every epoch's training and validation loss, as stored with this run." : "The recorded checkpoints so far; every epoch is stored when the run ends."}
      className="mt-6"
    >
      <LossChart points={points} totalEpochs={total} dots={!stored.length} caption="Training and validation loss for this run." />
    </Panel>
  );
}
