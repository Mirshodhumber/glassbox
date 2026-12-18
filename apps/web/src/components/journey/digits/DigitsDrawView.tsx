"use client";

import type { DigitPrediction, DigitsPredictStation } from "@glassbox/api-client";
import { type ReactNode, useEffect, useMemo, useState } from "react";

import { DrawingPad } from "@/components/digits/DrawingPad";
import { LayerStrip } from "@/components/digits/LayerStrip";
import { PixelGrid } from "@/components/digits/PixelGrid";
import { Scene3D, ScenePlaceholder } from "@/components/scene/Scene3D";
import { NetworkScene } from "@/components/scene/scenes";
import { useDigitPrediction } from "@/hooks/useDigitPrediction";
import { describeNetwork, topGuesses } from "@/lib/digits";
import { decodePixels } from "@/lib/pixels";

import { StationLayout } from "../StationLayout";
import { decode, percent } from "./shared";

const FIRST_EXAMPLE = 7;

function Trip({ result }: { result: DigitPrediction }) {
  const input = useMemo(() => decodePixels(result.prepared), [result.prepared]);
  const maps = useMemo(() => result.feature_maps.map(decodePixels), [result.feature_maps]);
  const pooled = useMemo(() => result.pooled_maps.map(decodePixels), [result.pooled_maps]);
  return (
    <Scene3D
      label="Your digit through every layer"
      description={`${describeNetwork({ subject: "Your drawing", predicted: result.digit, probabilities: result.probabilities, maps })} Every box is one number the network computed for it.`}
      fallback={<LayerStrip input={input} maps={maps} pooled={pooled} probabilities={result.probabilities} predicted={result.digit} />}
      scene={(view) => <NetworkScene input={input} maps={maps} pooled={pooled} probabilities={result.probabilities} predicted={result.digit} view={view} />}
    />
  );
}

export function DigitsDrawView({ data, narration }: { data: DigitsPredictStation; narration: ReactNode }) {
  const examples = useMemo(() => data.examples.map(decode), [data.examples]);
  const [start, setStart] = useState<Uint8Array | null>(examples.find((e) => e.label === FIRST_EXAMPLE)?.pixels ?? null);
  const predict = useDigitPrediction();
  const { mutate } = predict;

  // Read the starting example once, so the scene shows a real trip before anyone draws.
  useEffect(() => {
    if (start) mutate([...start]);
    // Only on arrival: later examples and drawings call mutate themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const result = predict.data;
  const [first, second] = result ? topGuesses(result.probabilities, 2) : [];

  const scene = (
    <div className="space-y-4">
      <div className="grid gap-4 rounded-2xl bg-zinc-900/60 p-4 ring-1 ring-white/10 sm:grid-cols-[auto_minmax(0,1fr)]">
        <DrawingPad
          start={start}
          onDraw={(pixels) => mutate(pixels)}
          onClear={() => {
            setStart(null);
            predict.reset();
          }}
        />
        <div className="min-w-0 space-y-3">
          <div aria-live="polite">
            {predict.isError ? (
              <p role="alert" className="text-sm text-rose-200">
                {predict.error.message}
              </p>
            ) : result ? (
              result.blank ? (
                <p className="text-sm text-zinc-300">There&apos;s hardly any ink yet, so any answer would be a guess. Draw a bigger digit.</p>
              ) : (
                <>
                  <p className="text-xs text-zinc-500">The network reads</p>
                  <p className="text-5xl font-semibold tabular-nums text-zinc-50">{result.digit}</p>
                  <p className="mt-1 text-sm text-zinc-400">
                    {percent(result.confidence)} sure
                    {second && second.p >= 0.01 && (
                      <>
                        {" "}
                        · next {second.digit} at {percent(second.p)}
                      </>
                    )}
                  </p>
                  {first && first.p < 0.6 && <p className="mt-1 text-xs text-amber-200">Not very sure: it looks like more than one digit.</p>}
                </>
              )
            ) : (
              <p className="text-sm text-zinc-400">{predict.isPending ? "Reading…" : "Draw a digit to see what the network makes of it."}</p>
            )}
          </div>
          {result && !result.blank && (
            <div className="flex items-center gap-2">
              <PixelGrid pixels={decodePixels(result.prepared)} size={28} label="Your drawing, shrunk and centred the way MNIST digits were" className="w-14" />
              <p className="text-[11px] leading-snug text-zinc-500">What the network actually reads: your strokes shrunk to 20×20, centred on 28×28.</p>
            </div>
          )}
          <div>
            <p className="text-xs text-zinc-500">Or start from a test digit:</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {examples.map((e) => (
                <button
                  key={e.label}
                  type="button"
                  onClick={() => {
                    setStart(e.pixels);
                    mutate([...e.pixels]);
                  }}
                  aria-label={`Load a handwritten ${e.label} from the test set`}
                  className="grid size-8 place-items-center rounded-md font-mono text-sm text-zinc-300 ring-1 ring-white/10 hover:bg-white/5"
                >
                  {e.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      {result && !result.blank ? <Trip result={result} /> : <ScenePlaceholder />}
    </div>
  );

  return <StationLayout scene={scene} narration={narration} />;
}
