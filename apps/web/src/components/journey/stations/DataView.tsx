"use client";

import type { DataStation } from "@glassbox/api-client";
import type { ReactNode } from "react";

import { GeoMap } from "@/components/charts/GeoMap";
import { HistogramChart } from "@/components/charts/HistogramChart";
import { Scene3D } from "@/components/scene/Scene3D";
import { DataScene } from "@/components/scene/scenes";
import { describeData } from "@/lib/describe";
import { formatNumber } from "@/lib/format";

import { Panel } from "../Panel";
import { StationLayout } from "../StationLayout";

export function DataView({ data, narration }: { data: DataStation; narration: ReactNode }) {
  const columns = data.columns.map((c) => c.name);
  const scene = (
    <Scene3D
      label="California, one column per neighbourhood"
      description={describeData(data.points, data.row_count)}
      fallback={<GeoMap points={data.points} />}
      scene={(view) => <DataScene points={data.points} view={view} />}
    />
  );
  return (
    <StationLayout scene={scene} narration={narration}>
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Panel title="Every column, profiled" note="Hover a bar to see how many rows fall in that range.">
        <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.columns.map((column) => (
            <li key={column.name}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm text-zinc-200">{column.label}</span>
                <span className="text-[11px] text-zinc-500">{column.unit}</span>
              </div>
              <p className="mt-0.5 text-xs leading-snug text-zinc-500">{column.description}</p>
              <HistogramChart
                histogram={column.histogram}
                label={`Distribution of ${column.label}`}
                className="mt-2"
                height={44}
                tone={column.name === "median_house_value" ? "emerald" : "violet"}
              />
              <p className="mt-1 text-[11px] tabular-nums text-zinc-500">
                mean {formatNumber(column.mean)} · spread {formatNumber(column.std)}
              </p>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="A few rows, exactly as stored">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="text-zinc-500">
              <tr>
                {data.columns.map((c) => (
                  <th key={c.name} scope="col" className="whitespace-nowrap px-2 py-1.5 font-medium">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-zinc-300">
              {data.sample_rows.map((row, i) => (
                <tr key={i} className="border-t border-white/5">
                  {columns.map((name) => (
                    <td key={name} className="whitespace-nowrap px-2 py-1.5">
                      {formatNumber(row[name] ?? 0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
    </StationLayout>
  );
}
