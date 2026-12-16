import type { TrainStation } from "@glassbox/api-client";
import type { ReactNode } from "react";
import Link from "next/link";

import { LossChart } from "@/components/run/LossChart";
import { formatFeature, formatMoney, formatSigned } from "@/lib/format";

import { ScenePlaceholder } from "@/components/scene/Scene3D";

import { Panel, Stat } from "../Panel";
import { StationLayout } from "../StationLayout";

export function TrainView({ data, narration }: { data: TrainStation; narration: ReactNode }) {
  const curve = data.loss_curve.map((p) => ({ epoch: p.epoch, loss: p.train_loss, val: p.val_loss }));
  const weights = Object.entries(data.weights).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const maxAbs = Math.max(...weights.map(([, w]) => Math.abs(w)), 1e-9);
  return (
    <StationLayout scene={<ScenePlaceholder />} narration={narration}>
    <div className="space-y-6">
      <dl className="grid gap-4 sm:grid-cols-4">
        <Stat label="Epochs" value={String(data.params.epochs)} />
        <Stat label="Learning rate" value={String(data.params.learning_rate)} />
        <Stat label="Training rows" value={data.train_rows.toLocaleString("en-US")} />
        <Stat label="Held back for testing" value={data.test_rows.toLocaleString("en-US")} />
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <LossChart
          points={curve}
          totalEpochs={curve.length}
          dots={false}
          caption="Every epoch of the reference model's training. The two lines fall together: it is learning patterns, not memorising rows."
        />

        <Panel
          title="What it learned"
          note="Weights on standardised features (how many spreads the price moves per spread of the feature), and the same thing in dollars."
        >
          <ul className="space-y-2.5">
            {weights.map(([name, w]) => (
              <li key={name} className="grid grid-cols-[9rem_1fr_4rem] items-center gap-3 text-xs">
                <span className="truncate text-zinc-400">{formatFeature(name)}</span>
                <span className="relative h-2 rounded-full bg-white/5">
                  <span
                    className={`absolute inset-y-0 rounded-full ${w >= 0 ? "left-1/2 bg-violet-400" : "right-1/2 bg-amber-400"}`}
                    style={{ width: `${(Math.abs(w) / maxAbs) * 50}%` }}
                  />
                </span>
                <span className="text-right tabular-nums text-zinc-300">{formatSigned(w)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-zinc-500">
            For example: each extra $10,000 of median income adds about{" "}
            <span className="text-zinc-300">{formatMoney(data.coefficients.median_income ?? 0)}</span> to the predicted
            price, all else equal.
          </p>
        </Panel>
      </div>

      <p className="text-sm text-zinc-400">
        Want to watch it happen?{" "}
        <Link href="/#live" className="text-violet-300 underline-offset-4 hover:underline">
          Train it live with your own settings →
        </Link>
      </p>
    </div>
    </StationLayout>
  );
}
