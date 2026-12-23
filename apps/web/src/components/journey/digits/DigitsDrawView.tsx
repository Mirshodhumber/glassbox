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
      low
      label="Your digit on its way through"
      description={`${describeNetwork({ subject: "Your drawing", predicted: result.digit, probabilities: result.probabilities, maps })} Every little box is one number it worked out.`}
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
      <div className="grid gap-4 border-4 border-edge bg-pane p-4 sm:grid-cols-[auto_minmax(0,1fr)]">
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
              <p role="alert" className="text-sm text-look">
                {predict.error.message}
              </p>
            ) : result ? (
              result.blank ? (
                <p className="text-sm text-ink">There&apos;s hardly any ink yet, so any answer would be a guess. Draw a bigger digit.</p>
              ) : (
                <>
                  <p className="text-xs text-soft">The machine reads</p>
                  <p className="text-5xl font-semibold tabular-nums text-ink">{result.digit}</p>
                  <p className="mt-1 text-sm text-soft">
                    {percent(result.confidence)} sure
                    {second && second.p >= 0.01 && `, then ${second.digit} at ${percent(second.p)}`}
                  </p>
                  {first && first.p < 0.6 && <p className="mt-1 text-xs text-ink">Not very sure: it looks like more than one digit.</p>}
                </>
              )
            ) : (
              <p className="text-sm text-soft">{predict.isPending ? "Reading…" : "Draw a digit to see what the machine makes of it."}</p>
            )}
          </div>
          {result && !result.blank && (
            <div className="flex items-center gap-2">
              <PixelGrid pixels={decodePixels(result.prepared)} size={28} label="Your drawing, shrunk and centred the way MNIST digits were" className="w-14" />
              <p className="text-xs leading-snug text-soft">What it really reads: your strokes, shrunk and centred.</p>
            </div>
          )}
          <div>
            <p className="text-xs text-soft">Or start from a test digit:</p>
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
                  className="chip"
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
