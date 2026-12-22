"use client";

import type { DigitsEvaluateStation } from "@glassbox/api-client";
import { type ReactNode, useMemo } from "react";

import { ConfusionMatrix } from "@/components/digits/ConfusionMatrix";
import { PixelGrid } from "@/components/digits/PixelGrid";
import { mostConfused } from "@/lib/digits";

import { Panel, Stat } from "../Panel";
import { StationLayout } from "../StationLayout";
import { decode, DigitBars, Figure, percent } from "./shared";

export function DigitsTestingView({ data, narration }: { data: DigitsEvaluateStation; narration: ReactNode }) {
  const mistakes = useMemo(() => data.mistakes.map((m) => ({ ...m, image: decode(m.image) })), [data.mistakes]);
  const worst = mostConfused(data.confusion);
  const tested = data.confusion.flat().reduce((a, b) => a + b, 0);
  const wrong = Math.round(tested * (1 - data.accuracy));

  const scene = (
    <Figure
      label="Every test digit: what it was, what the network read"
      description={`${tested.toLocaleString("en-US")} digits it never trained on. ${percent(data.accuracy)} land on the green diagonal.${
        worst ? ` Its most common mistake: reading a ${worst.truth} as a ${worst.readAs} (${worst.count} times).` : ""
      }`}
    >
      <ConfusionMatrix confusion={data.confusion} />
    </Figure>
  );

  return (
    <StationLayout scene={scene} narration={narration}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Accuracy" value={percent(data.accuracy)} hint={`${wrong} of ${tested.toLocaleString("en-US")} wrong`} />
          <Stat label="Guessing" value={percent(data.baseline_accuracy, 0)} hint="one digit in ten" />
          <Stat label="Test loss" value={data.test_loss.toFixed(3)} hint="cross-entropy, lower is better" />
          <Stat label="Hardest digit" value={String(data.per_digit.indexOf(Math.min(...data.per_digit)))} hint={percent(Math.min(...data.per_digit))} />
        </dl>
        <Panel title="Accuracy for each digit" note={`Out of ${Math.round(tested / 10)} test images of each.`}>
          <DigitBars values={data.per_digit} format={(v) => percent(v, 0)} label="Test accuracy per digit" tone="emerald" />
        </Panel>
        <Panel
          title="The mistakes it was surest about"
          note="Wrong answers given with the highest confidence. Some are honest mistakes; some you might have misread too."
        >
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-8">
            {mistakes.map((m, i) => (
              <li key={i} className="text-center">
                <PixelGrid pixels={m.image.pixels} size={28} label={`A ${m.image.label} the network read as ${m.predicted}`} className="w-full" />
                <p className="mt-1 text-[11px] leading-tight text-zinc-400">
                  read <span className="font-mono text-rose-200">{m.predicted}</span> · {percent(m.confidence, 0)}
                  <br />
                  meant <span className="font-mono text-emerald-200">{m.image.label}</span>
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </StationLayout>
  );
}
