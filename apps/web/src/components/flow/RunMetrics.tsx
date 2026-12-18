"use client";

import type { Metric, Run, Span } from "@glassbox/api-client";
import { useQuery } from "@tanstack/react-query";

import { Panel } from "@/components/journey/Panel";
import { LossChart } from "@/components/run/LossChart";
import { api } from "@/lib/api";
import { type LossPoint, lossCurve } from "@/lib/insights";

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

function fromMetrics(metrics: Metric[]): LossPoint[] {
  const byStep = new Map<number, LossPoint>();
  for (const m of metrics) {
    const point = byStep.get(m.step) ?? { at: m.step, loss: Number.NaN };
    if (m.name === "train_loss") point.loss = m.value;
    if (m.name === "val_loss") point.val = m.value;
    byStep.set(m.step, point);
  }
  return [...byStep.values()].filter((p) => Number.isFinite(p.loss)).sort((a, b) => a.at - b.at);
}

/** How many batches make an epoch, for runs that check in within one (recorded when the network is built). */
function batchesPerEpoch(spans: Span[]): number | null {
  const value = spans.find((s) => s.name === "build_network")?.attributes.batches_per_epoch;
  return isNumber(value) ? value : null;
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
  const epochs = isNumber(run.params.epochs) ? run.params.epochs : 0;
  const perEpoch = batchesPerEpoch(spans);
  const unit = perEpoch ? "batch" : "epoch";
  const total = Math.max(perEpoch ? epochs * perEpoch : epochs, points.at(-1)?.at ?? 1);
  return (
    <Panel
      title={perEpoch ? "Loss at every checkpoint" : "Loss at every epoch"}
      note={
        stored.length
          ? `Every ${perEpoch ? "checkpoint" : "epoch"}'s training and test loss, as stored with this run.`
          : `The ${perEpoch ? "checkpoints" : "recorded epochs"} so far; all of them are stored when the run ends.`
      }
      className="mt-6"
    >
      <LossChart
        points={points}
        total={total}
        unit={unit}
        dots={!stored.length || Boolean(perEpoch)}
        caption={
          perEpoch
            ? "Cross-entropy loss on the last batches seen (solid) and on the 1,000 unseen test digits (dashed)."
            : "Training and validation loss for this run."
        }
      />
    </Panel>
  );
}
