"use client";

import type { DigitsPrepareStation } from "@glassbox/api-client";
import { type ReactNode, useMemo } from "react";

import { PixelGrid } from "@/components/digits/PixelGrid";
import { decodePixels } from "@/lib/pixels";

import { Panel, Stat } from "../Panel";
import { StationLayout } from "../StationLayout";
import { count, decode, Figure } from "./shared";

const MIDDLE_ROW = 14;

export function DigitsPixelsView({ data, narration }: { data: DigitsPrepareStation; narration: ReactNode }) {
  const means = useMemo(() => data.mean_digits.map(decodePixels), [data.mean_digits]);
  const spread = useMemo(() => decodePixels(data.pixel_spread), [data.pixel_spread]);
  const example = useMemo(() => decode(data.example), [data.example]);
  const row = [...example.pixels.slice(MIDDLE_ROW * 28, MIDDLE_ROW * 28 + 28)];
  const inked = row.map((v, i) => ({ v, i })).filter(({ v }) => v > 0);

  const scene = (
    <Figure
      label="The average of every digit, and where they differ"
      description={`Each average is the mean of ${data.train_per_digit[0]} training images; bright pixels are where that digit usually has ink. The last image shows how much each pixel varies across all of them: the bright ring is where digits differ, and so where the clues are. ${data.unused_pixels} pixels near the border are blank in every image.`}
    >
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
        {means.map((m, digit) => (
          <div key={digit} className="text-center">
            <PixelGrid pixels={m} size={28} tone="violet" label={`The average handwritten ${digit}`} className="w-full" />
            <span className="mt-1 block font-mono text-xs text-zinc-400">{digit}</span>
          </div>
        ))}
        <div className="col-span-2 text-center sm:col-span-2">
          <PixelGrid pixels={spread} size={28} tone="cyan" label="How much each pixel varies across all training images" className="mx-auto w-full max-w-[9rem]" />
          <span className="mt-1 block text-xs text-zinc-400">where digits differ</span>
        </div>
      </div>
    </Figure>
  );

  return (
    <StationLayout scene={scene} narration={narration}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Scaled range" value="0 – 1" hint="ink ÷ 255" />
          <Stat label="Never-used pixels" value={`${data.unused_pixels} of 784`} hint="blank in every image" />
          <Stat label="Training images" value={count(data.train_per_digit.reduce((a, b) => a + b, 0))} hint={`${data.train_per_digit[0]} per digit`} />
          <Stat label="Test images" value={count(data.test_per_digit.reduce((a, b) => a + b, 0))} hint={`${data.test_per_digit[0]} per digit, never trained on`} />
        </dl>
        <Panel
          title={`Scaling one row of the ${example.label}`}
          note={`Row ${MIDDLE_ROW + 1} of 28, its inked pixels only. Dividing by 255 keeps every value between 0 and 1, so no single input can swamp the weights it meets.`}
        >
          <div className="overflow-x-auto">
            <table className="min-w-full text-center font-mono text-xs tabular-nums">
              <tbody>
                <tr>
                  <th scope="row" className="pr-3 text-left font-sans font-normal text-zinc-500">
                    Stored
                  </th>
                  {inked.map(({ v, i }) => (
                    <td key={i} className="px-1.5 py-1 text-zinc-300">
                      {v}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="pr-3 text-left font-sans font-normal text-zinc-500">
                    Scaled
                  </th>
                  {inked.map(({ v, i }) => (
                    <td key={i} className="px-1.5 py-1 text-violet-200">
                      {(v / 255).toFixed(2)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </StationLayout>
  );
}
