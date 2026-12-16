import type { FeaturesStation } from "@glassbox/api-client";
import type { ReactNode } from "react";

import { ScatterChart } from "@/components/charts/ScatterChart";
import { formatCompactMoney, formatFeature, formatSigned } from "@/lib/format";

import { ScenePlaceholder } from "@/components/scene/Scene3D";

import { Panel } from "../Panel";
import { StationLayout } from "../StationLayout";

export function FeaturesView({ data, narration }: { data: FeaturesStation; narration: ReactNode }) {
  const ranked = [...data.features].sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
  return (
    <StationLayout scene={<ScenePlaceholder />} narration={narration}>
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel
        title="How strongly each feature moves with price"
        note="Correlation runs from −1 (price falls as the feature rises) to +1 (they rise together). Ratios marked “derived” were computed from raw totals."
      >
        <ul className="space-y-3">
          {ranked.map((f) => (
            <li key={f.name}>
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="text-zinc-200">
                  {f.label}
                  {f.engineered && (
                    <span className="ml-2 rounded bg-cyan-400/10 px-1.5 py-0.5 text-[10px] text-cyan-300">derived</span>
                  )}
                </span>
                <span className={`tabular-nums ${f.correlation >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                  {formatSigned(f.correlation)}
                </span>
              </div>
              <div className="relative mt-1.5 h-1.5 rounded-full bg-white/5">
                <span
                  className={`absolute inset-y-0 rounded-full ${f.correlation >= 0 ? "left-1/2 bg-emerald-400" : "right-1/2 bg-rose-400"}`}
                  style={{ width: `${Math.abs(f.correlation) * 50}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] leading-snug text-zinc-500">{f.description}</p>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        title={`${formatFeature(data.scatter.feature)} against price`}
        note="The strongest single signal. Each dot is a neighbourhood: richer areas cost more, but the wide spread shows income alone can't tell the whole story."
      >
        <ScatterChart
          points={data.scatter.points}
          xLabel={`${formatFeature(data.scatter.feature)} ($10,000s, 1990)`}
          yLabel="Median house value"
          label={`Scatter of ${formatFeature(data.scatter.feature)} against median house value`}
          formatY={formatCompactMoney}
        />
      </Panel>
    </div>
    </StationLayout>
  );
}
