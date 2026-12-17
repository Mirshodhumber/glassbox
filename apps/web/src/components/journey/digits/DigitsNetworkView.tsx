"use client";

import type { DigitsNetworkStation } from "@glassbox/api-client";
import { type ReactNode, useMemo } from "react";

import { LayerStrip } from "@/components/digits/LayerStrip";
import { WeightGrid, weightScale } from "@/components/digits/WeightGrid";
import { Scene3D } from "@/components/scene/Scene3D";
import { NetworkScene } from "@/components/scene/scenes";
import { describeNetwork } from "@/lib/digits";
import { decodePixels } from "@/lib/pixels";

import { Panel, Stat } from "../Panel";
import { StationLayout } from "../StationLayout";
import { count, decode } from "./shared";

export function DigitsNetworkView({ data, narration }: { data: DigitsNetworkStation; narration: ReactNode }) {
  const example = useMemo(() => decode(data.example), [data.example]);
  const maps = useMemo(() => data.feature_maps.map(decodePixels), [data.feature_maps]);
  const pooled = useMemo(() => data.pooled_maps.map(decodePixels), [data.pooled_maps]);
  const scale = weightScale(data.filters);
  const description = describeNetwork({ subject: `This ${example.label}`, predicted: data.predicted, probabilities: data.probabilities, maps });

  const scene = (
    <Scene3D
      label={`One test digit through every layer`}
      description={`${description} Every box is one number the trained network computed.`}
      fallback={
        <LayerStrip input={example.pixels} maps={maps} pooled={pooled} probabilities={data.probabilities} predicted={data.predicted} label={example.label} />
      }
      scene={(view) => (
        <NetworkScene input={example.pixels} maps={maps} pooled={pooled} probabilities={data.probabilities} predicted={data.predicted} view={view} />
      )}
    />
  );

  return (
    <StationLayout scene={scene} narration={narration}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Weights to learn" value={count(data.parameters)} hint="every one starts random" />
          <Stat label="Filters" value="8" hint="3 × 3 weights each" />
          <Stat label="Layers" value={String(data.layers.length)} hint="input to probabilities" />
          <Stat label="This digit" value={`reads ${data.predicted}`} hint={`it is a ${example.label}`} />
        </dl>
        <Panel title="The layers, in order" note="Shapes are rows × columns × maps. Only the convolution and the dense layer have weights; the rest are fixed rules.">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-zinc-500">
                <tr>
                  <th scope="col" className="pb-2 pr-4 font-normal">Layer</th>
                  <th scope="col" className="pb-2 pr-4 font-normal">Output shape</th>
                  <th scope="col" className="pb-2 pr-4 text-right font-normal">Weights</th>
                  <th scope="col" className="pb-2 font-normal">What it does</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.layers.map((layer) => (
                  <tr key={layer.name}>
                    <td className="py-2 pr-4 font-mono text-xs text-zinc-200">{layer.name}</td>
                    <td className="py-2 pr-4 font-mono text-xs tabular-nums text-zinc-400">{layer.shape.join(" × ")}</td>
                    <td className="py-2 pr-4 text-right font-mono text-xs tabular-nums text-zinc-300">{layer.parameters ? count(layer.parameters) : "—"}</td>
                    <td className="py-2 text-xs leading-relaxed text-zinc-400">{layer.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel
          title="The 8 trained filters"
          note="Violet weights reward ink under them; cyan weights punish it. A filter responds most where the strokes match its pattern: an edge, a corner, a slope."
        >
          <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
            {data.filters.map((weights, i) => (
              <div key={i} className="text-center">
                <WeightGrid weights={weights} scale={scale} label={`Filter ${i + 1}`} className="w-full" />
                <span className="mt-1 block text-[11px] text-zinc-500">{i + 1}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </StationLayout>
  );
}
