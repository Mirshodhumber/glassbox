"use client";

import type { FeaturesStation } from "@glassbox/api-client";
import { type ReactNode, useState } from "react";

import { ScatterChart } from "@/components/charts/ScatterChart";
import { Scene3D } from "@/components/scene/Scene3D";
import { FeaturesScene } from "@/components/scene/scenes";
import { describeFeatures } from "@/lib/describe";
import { formatCompactMoney, formatFeature, formatSigned } from "@/lib/format";

import { Panel } from "../Panel";
import { StationLayout } from "../StationLayout";

type Feature = FeaturesStation["features"][number];

function AxisPicker({ label, value, features, onChange }: { label: string; value: string; features: Feature[]; onChange: (name: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-soft">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md bg-tile text-tile-ink px-2.5 py-1.5 text-xs ring-2 ring-edge"
      >
        {features.map((f) => (
          <option key={f.name} value={f.name}>
            {f.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FeaturesView({ data, narration }: { data: FeaturesStation; narration: ReactNode }) {
  const ranked = [...data.features].sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
  const names = data.features.map((f) => f.name);
  const [x, setX] = useState(names.includes("median_income") ? "median_income" : names[0]);
  const [z, setZ] = useState(names.includes("latitude") ? "latitude" : names[1]);
  // Picking the feature already on the other axis swaps the two, so the axes never show the same thing.
  const pickX = (name: string) => {
    if (name === z) setZ(x);
    setX(name);
  };
  const pickZ = (name: string) => {
    if (name === x) setX(z);
    setZ(name);
  };

  const scene = (
    <Scene3D
      label="Two clues and the price, in 3D"
      description={describeFeatures(data.rows, x, z, data.target)}
      fallback={
        <ScatterChart
          points={data.rows.map((r) => ({ x: r[x], y: r[data.target] }))}
          xLabel={formatFeature(x)}
          yLabel="Median house value"
          label={`Scatter of ${formatFeature(x)} against median house value`}
          formatY={formatCompactMoney}
        />
      }
      controls={
        <div className="flex flex-wrap gap-4">
          <AxisPicker label="Across" value={x} features={data.features} onChange={pickX} />
          <AxisPicker label="Deep" value={z} features={data.features} onChange={pickZ} />
        </div>
      }
      scene={(view) => <FeaturesScene rows={data.rows} x={x} z={z} target={data.target} view={view} />}
    />
  );

  return (
    <StationLayout scene={scene} narration={narration}>
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel
        title="How strongly each feature moves with price"
        note="Correlation runs from −1 (price falls as the feature rises) to +1 (they rise together). Ratios marked “derived” were computed from raw totals."
      >
        <ul className="space-y-3">
          {ranked.map((f) => (
            <li key={f.name}>
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="text-ink">
                  {f.label}
                  {f.engineered && (
                    <span className="ml-2 rounded bg-tile px-1.5 py-0.5 text-xs text-ink">derived</span>
                  )}
                </span>
                <span className={`tabular-nums ${f.correlation >= 0 ? "text-ink" : "text-look"}`}>
                  {formatSigned(f.correlation)}
                </span>
              </div>
              <div className="relative mt-1.5 h-1.5 rounded-full bg-ground">
                <span
                  className={`absolute inset-y-0 ${f.correlation >= 0 ? "left-1/2 bg-edge" : "right-1/2 bg-look-fill"}`}
                  style={{ width: `${Math.abs(f.correlation) * 50}%` }}
                />
              </div>
              <p className="mt-1 text-xs leading-snug text-soft">{f.description}</p>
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
