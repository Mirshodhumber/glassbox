"use client";

import type { StationData } from "@glassbox/api-client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { ReactNode } from "react";

import { ScenePlaceholder } from "@/components/scene/Scene3D";
import { fetchJourney, fetchStation } from "@/lib/journeys";
import { ASK_ON } from "@/lib/site";

import { DigitsDataView } from "./digits/DigitsDataView";
import { DigitsDrawView } from "./digits/DigitsDrawView";
import { DigitsLearningView } from "./digits/DigitsLearningView";
import { DigitsNetworkView } from "./digits/DigitsNetworkView";
import { DigitsPixelsView } from "./digits/DigitsPixelsView";
import { DigitsTestingView } from "./digits/DigitsTestingView";
import { LmEngineView } from "./lm/LmEngineView";
import { LmLearningView } from "./lm/LmLearningView";
import { LmStoriesView } from "./lm/LmStoriesView";
import { LmTokensView } from "./lm/LmTokensView";
import { StationLayout } from "./StationLayout";
import { CleanView } from "./stations/CleanView";
import { DataView } from "./stations/DataView";
import { EvaluateView } from "./stations/EvaluateView";
import { FeaturesView } from "./stations/FeaturesView";
import { PredictView } from "./stations/PredictView";
import { TrainView } from "./stations/TrainView";

function StationBody({ data, narration }: { data: StationData; narration: ReactNode }) {
  switch (data.kind) {
    case "data":
      return <DataView data={data} narration={narration} />;
    case "clean":
      return <CleanView data={data} narration={narration} />;
    case "features":
      return <FeaturesView data={data} narration={narration} />;
    case "train":
      return <TrainView data={data} narration={narration} />;
    case "evaluate":
      return <EvaluateView data={data} narration={narration} />;
    case "predict":
      return <PredictView data={data} narration={narration} />;
    case "digits_data":
      return <DigitsDataView data={data} narration={narration} />;
    case "digits_prepare":
      return <DigitsPixelsView data={data} narration={narration} />;
    case "digits_network":
      return <DigitsNetworkView data={data} narration={narration} />;
    case "digits_train":
      return <DigitsLearningView data={data} narration={narration} />;
    case "digits_evaluate":
      return <DigitsTestingView data={data} narration={narration} />;
    case "digits_predict":
      return <DigitsDrawView data={data} narration={narration} />;
    case "lm_stories":
      return <LmStoriesView data={data} narration={narration} />;
    case "lm_tokens":
      return <LmTokensView data={data} narration={narration} />;
    case "lm_learning":
      return <LmLearningView data={data} narration={narration} />;
    case "lm_engine":
      return <LmEngineView data={data} narration={narration} />;
  }
}

/** One station: the step-by-step header, narration, its data views, and back / next. */
export function StationPage({ slug, station, narration }: { slug: string; station: string; narration: ReactNode }) {
  const journey = useQuery({ queryKey: ["journey", slug], queryFn: () => fetchJourney(slug) });
  const data = useQuery({ queryKey: ["station", slug, station], queryFn: () => fetchStation(slug, station) });

  const stations = journey.data?.stations ?? [];
  const index = stations.findIndex((s) => s.slug === station);
  const current = stations[index];
  const previous = index > 0 ? stations[index - 1] : undefined;
  const next = index >= 0 ? stations[index + 1] : undefined;
  const error = journey.error ?? data.error;

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <nav aria-label="Stations" className="overflow-x-auto [scrollbar-width:none]">
        <ol className="flex min-w-max gap-2">
          {stations.map((s) => {
            const active = s.slug === station;
            return (
              <li key={s.slug}>
                <Link
                  href={`/journeys/${slug}/${s.slug}`}
                  aria-current={active ? "step" : undefined}
                  className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs ring-1 transition ${
                    active ? "bg-violet-500/20 text-violet-100 ring-violet-400/40" : "text-zinc-400 ring-white/10 hover:bg-white/5 hover:text-zinc-200"
                  }`}
                >
                  <span className="grid size-5 place-items-center rounded-full bg-white/10 font-mono text-[10px]">{s.order}</span>
                  {s.title}
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      <header className="mt-8">
        <p className="text-sm text-violet-300">
          <Link href={`/journeys/${slug}`} className="hover:underline">
            {journey.data?.title ?? "Journey"}
          </Link>
          {current && <> · Station {current.order} of {stations.length}</>}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-50">{current?.title ?? " "}</h1>
        {current && <p className="mt-2 max-w-2xl text-zinc-400">{current.summary}</p>}
        {ASK_ON && current && (
          <Link
            href={`/ask?q=${encodeURIComponent(`What happens in the ${current.title} step, and why does it matter?`)}`}
            className="mt-3 inline-flex items-center gap-1.5 text-sm text-violet-300 hover:underline"
          >
            Ask about this step →
          </Link>
        )}
      </header>

      {error ? (
        <StationLayout
          narration={narration}
          scene={
            <ScenePlaceholder>
              <div className="space-y-3">
                <p role="alert" className="text-sm text-rose-200">
                  {error.message}
                </p>
                <p className="text-xs text-zinc-500">The explanation beside this still works without it.</p>
                <button
                  type="button"
                  onClick={() => {
                    void journey.refetch();
                    void data.refetch();
                  }}
                  className="rounded-lg px-3 py-1.5 text-xs text-zinc-200 ring-1 ring-white/15 hover:bg-white/5"
                >
                  Try again
                </button>
              </div>
            </ScenePlaceholder>
          }
        />
      ) : data.data ? (
        <StationBody data={data.data} narration={narration} />
      ) : (
        <StationLayout narration={narration} scene={<ScenePlaceholder />} />
      )}

      <footer className="mt-12 flex items-center justify-between border-t border-white/5 pt-6 text-sm">
        {previous ? (
          <Link href={`/journeys/${slug}/${previous.slug}`} className="text-zinc-400 hover:text-zinc-100">
            ← {previous.title}
          </Link>
        ) : (
          <Link href={`/journeys/${slug}`} className="text-zinc-400 hover:text-zinc-100">
            ← Overview
          </Link>
        )}
        {next && (
          <Link href={`/journeys/${slug}/${next.slug}`} className="rounded-xl bg-violet-500 px-4 py-2 font-semibold text-white hover:bg-violet-400">
            Next: {next.title} →
          </Link>
        )}
      </footer>
    </div>
  );
}
