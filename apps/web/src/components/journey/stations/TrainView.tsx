"use client";

import type { TrainStation } from "@glassbox/api-client";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";

import { LossChart } from "@/components/run/LossChart";
import { Scene3D } from "@/components/scene/Scene3D";
import { TrainScene } from "@/components/scene/scenes";
import { type LiveTraining, useLiveTraining } from "@/hooks/useLiveTraining";
import { describeTrain, formatLoss } from "@/lib/describe";
import { formatFeature, formatMoney, formatSigned } from "@/lib/format";
import { lossCurve } from "@/lib/insights";

import { Panel, Stat } from "../Panel";
import { StationLayout } from "../StationLayout";

const X = "median_income";
const Z = "latitude";
const TARGET = "median_house_value";
const RATES = [0.01, 0.1, 0.3, 0.5];

function LiveMessage({ live }: { live: LiveTraining }) {
  if (live.error) {
    return (
      <p role="alert" className="text-xs text-look">
        {live.error}
      </p>
    );
  }
  if (live.diverged) {
    return (
      <p role="alert" className="border-2 border-look bg-tile p-3 text-xs leading-relaxed">
        Steps of {live.learningRate} are too big. Each one overshoots, so the error grew
        instead of shrinking: by round {live.diverged.epochs} it had reached{" "}
        {formatLoss(live.latest?.trainLoss ?? Number.NaN)}. Glassbox stopped the run there. The sheet sits at the edge of
        the chart because its guesses are off the scale. Try 0.3 or smaller.
      </p>
    );
  }
  if (live.status === "done" && live.r2 !== null) {
    return (
      <p className="text-xs text-soft">
        Done. This model explains <span className="font-semibold text-ink">{Math.round(live.r2 * 100)}%</span> of
        price differences in neighbourhoods it never saw.
      </p>
    );
  }
  return null;
}

export function TrainView({ data, narration }: { data: TrainStation; narration: ReactNode }) {
  const curve = data.loss_curve.map((p) => ({ at: p.epoch, loss: p.train_loss, val: p.val_loss }));
  const weights = Object.entries(data.weights).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const maxAbs = Math.max(...weights.map(([, w]) => Math.abs(w)), 1e-9);
  const total = data.history.length;
  const epochs = data.params.epochs ?? total;

  const [epoch, setEpoch] = useState(total);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(0.1);
  const live = useLiveTraining(epochs);
  const isLive = live.status !== "idle";
  const busy = live.status === "starting" || live.status === "streaming";

  const atEnd = epoch >= total;
  const isPlaying = playing && !atEnd;
  useEffect(() => {
    if (!isPlaying) return;
    const id = setInterval(() => setEpoch((e) => Math.min(e + 1, total)), 50);
    return () => clearInterval(id);
  }, [isPlaying, total]);

  const togglePlay = () => {
    if (isPlaying) return setPlaying(false);
    if (atEnd) setEpoch(1);
    setPlaying(true);
  };

  const reference = data.history[Math.max(0, Math.min(epoch, total) - 1)];
  const model = isLive && live.latest ? live.latest.model : reference;
  const shownEpoch = isLive ? (live.latest?.epoch ?? 0) : epoch;
  const shownTotal = isLive ? epochs : total;
  const loss = isLive ? (live.latest?.trainLoss ?? Number.NaN) : (data.loss_curve[epoch - 1]?.train_loss ?? Number.NaN);

  let description = describeTrain({ epoch: shownEpoch, total: shownTotal, model, x: X, z: Z, loss });
  description += " Dots are real training neighbourhoods; their other clues vary, so they sit above or below the sheet.";
  if (live.diverged) description += " This run broke: the error grew instead of shrinking.";

  const controls = (
    <div className="space-y-3">
      {isLive ? (
        <p aria-live="polite" className="text-xs tabular-nums text-soft">
          Live run, step size <span className="text-ink">{live.learningRate}</span> ·{" "}
          {live.status === "starting"
            ? "starting…"
            : live.latest
              ? `round ${shownEpoch} of ${shownTotal}, error ${formatLoss(loss)}`
              : "waiting for the first round…"}
          {live.runId && (
            <>
              {" · "}
              <Link href={`/runs/${live.runId}`} className="text-ink hover:underline">
                every step
              </Link>
            </>
          )}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="button" onClick={togglePlay} className="chip">
            {isPlaying ? "Pause" : atEnd ? "Replay" : "Play"}
          </button>
          <input
            type="range"
            min={1}
            max={total}
            value={epoch}
            aria-label="Round of training"
            onChange={(e) => {
              setPlaying(false);
              setEpoch(Number(e.target.value));
            }}
            className="min-w-0 flex-1"
          />
          <p className="w-full text-right text-xs tabular-nums text-soft sm:w-44 sm:shrink-0">
            Round {epoch} of {total}, error {formatLoss(loss)}
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-side pt-3">
        <span id="live-rate" className="text-xs text-soft">
          Train it live. Step size:
        </span>
        <div role="group" aria-labelledby="live-rate" className="flex gap-1.5">
          {RATES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={rate === r}
              disabled={busy}
              onClick={() => setRate(r)}
              className="chip"
            >
              {r}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setPlaying(false);
            void live.start(rate);
          }}
          className="btn btn-main disabled:cursor-not-allowed"
        >
          {busy ? "Training…" : "Start"}
        </button>
        {isLive && !busy && (
          <button type="button" onClick={live.reset} className="chip">
            Back to the first run
          </button>
        )}
      </div>
      <LiveMessage live={live} />
    </div>
  );

  const scene = (
    <Scene3D
      label="Its guesses, tilting towards the real prices"
      description={description}
      fallback={
        isLive ? (
          <LossChart points={lossCurve(live.spans)} total={epochs} caption="Training error at each recorded epoch of the live run." />
        ) : (
          <LossChart points={curve.slice(0, epoch)} total={total} dots={false} caption="Training and validation error up to the chosen epoch." />
        )
      }
      controls={controls}
      scene={(view) => (
        <TrainScene rows={data.rows} means={data.feature_means} model={model} x={X} z={Z} target={TARGET} view={view} />
      )}
    />
  );

  return (
    <StationLayout scene={scene} narration={narration}>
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
            total={curve.length}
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
                  <span className="truncate text-soft">{formatFeature(name)}</span>
                  <span className="relative h-2 bg-ground">
                    <span
                      className={`absolute inset-y-0 ${w >= 0 ? "left-1/2 bg-edge" : "right-1/2 bg-look-fill"}`}
                      style={{ width: `${(Math.abs(w) / maxAbs) * 50}%` }}
                    />
                  </span>
                  <span className="text-right tabular-nums text-ink">{formatSigned(w)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-soft">
              For example: each extra $10,000 of median income adds about{" "}
              <span className="text-ink">{formatMoney(data.coefficients.median_income ?? 0)}</span> to the
              predicted price, all else equal.
            </p>
          </Panel>
        </div>

        <p className="text-sm text-soft">
          Want to see every step of a run as a trace?{" "}
          <Link href="/engineers#live" className="text-ink underline-offset-4 hover:underline">
            Open the live demo
          </Link>
        </p>
      </div>
    </StationLayout>
  );
}
