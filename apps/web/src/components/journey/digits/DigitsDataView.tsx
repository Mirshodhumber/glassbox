"use client";

import type { DigitsDataStation } from "@glassbox/api-client";
import { type ReactNode, useMemo } from "react";

import { HistogramChart } from "@/components/charts/HistogramChart";
import { PixelGrid } from "@/components/digits/PixelGrid";

import { Panel, Stat } from "../Panel";
import { StationLayout } from "../StationLayout";
import { count, decode, DigitBars, Figure, percent } from "./shared";

/** The example digit as the 784 numbers the network actually receives. */
function NumberGrid({ pixels, label }: { pixels: Uint8Array; label: number }) {
  return (
    <div className="overflow-x-auto">
      <div
        role="img"
        aria-label={`This ${label} as 784 numbers between 0 and 255, one per pixel; most are 0.`}
        className="grid min-w-[560px] grid-cols-[repeat(28,minmax(0,1fr))] gap-px font-mono text-[7px] leading-none"
      >
        {[...pixels].map((v, i) => (
          <span
            key={i}
            aria-hidden
            className={`flex aspect-square items-center justify-center rounded-[1px] ${v > 127 ? "text-tile-ink" : "text-on-shut-soft"}`}
            style={{ backgroundColor: `rgb(${v} ${v} ${v} / ${v ? 0.9 : 0.03})` }}
          >
            {v || "·"}
          </span>
        ))}
      </div>
    </div>
  );
}

export function DigitsDataView({ data, narration }: { data: DigitsDataStation; narration: ReactNode }) {
  const samples = useMemo(() => data.samples.map(decode), [data.samples]);
  const example = useMemo(() => decode(data.example), [data.example]);
  const perRow = samples.length / 10;

  const scene = (
    <Figure
      label="Real handwriting from the sample"
      description={`${perRow} training images of each digit, exactly as stored: 28×28 pixels, white ink on black. Different people, different pens, different slants; the network has to see past all of it.`}
    >
      <div className="grid grid-cols-8 gap-1">
        {samples.map((s, i) => (
          <PixelGrid key={i} pixels={s.pixels} size={28} label={`A handwritten ${s.label}`} className="w-full" />
        ))}
      </div>
    </Figure>
  );

  return (
    <StationLayout scene={scene} narration={narration}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Training images" value={count(data.train_images)} hint="the network learns from these" />
          <Stat label="Test images" value={count(data.test_images)} hint="kept back to grade it" />
          <Stat label="Numbers per image" value="784" hint="28 × 28 pixels" />
          <Stat label="Blank pixels" value={percent(data.blank_fraction, 0)} hint="pure paper, value 0" />
        </dl>
        <Panel title={`One ${example.label}, as the network sees it`} note="Every square is one number: 0 for paper, up to 255 for full ink. This grid is the whole input; there is no picture anywhere else.">
          <NumberGrid pixels={example.pixels} label={example.label} />
        </Panel>
        <div className="grid gap-6 md:grid-cols-2">
          <Panel title="Training images of each digit" note="A balanced sample: every digit gets the same number of examples, so none is favoured.">
            <DigitBars values={data.per_digit} format={count} label="Training images per digit" />
          </Panel>
          <Panel title="How dark the ink is" note="Among pixels with any ink at all. Most strokes are fully dark in the middle and soft at the edges.">
            <HistogramChart histogram={data.ink_histogram} label="Ink levels of the inked pixels" format={(v) => String(Math.round(v))} />
          </Panel>
        </div>
      </div>
    </StationLayout>
  );
}
