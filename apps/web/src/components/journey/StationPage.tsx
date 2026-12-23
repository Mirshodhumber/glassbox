"use client";

import type { StationData } from "@glassbox/api-client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { ReactNode } from "react";

import { ScenePlaceholder } from "@/components/scene/Scene3D";
import { fetchJourney, fetchStation, JOURNEY_META, JOURNEYS, stationTitle } from "@/lib/journeys";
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

  // The steps' names ship with the page, so the bar and the title are there before the lesson loads.
  const stations: { slug: string; title: string; order: number; summary?: string }[] =
    journey.data?.stations ?? (JOURNEYS[slug] ?? []).map((s, i) => ({ slug: s, title: stationTitle(slug, s), order: i + 1 }));
  const index = stations.findIndex((s) => s.slug === station);
  const current = stations[index];
  const previous = index > 0 ? stations[index - 1] : undefined;
  const next = index >= 0 ? stations[index + 1] : undefined;
  const error = journey.error ?? data.error;

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
      <nav aria-label="Steps">
        <p className="text-sm">
          <Link href={`/journeys/${slug}`} className="underline">
            {JOURNEY_META[slug]?.title ?? journey.data?.title ?? "All steps"}
          </Link>
          {current && (
            <span className="text-soft">
              , step {current.order} of {stations.length}
            </span>
          )}
        </p>
        <ol className="mt-3 flex gap-1.5">
          {stations.map((s, i) => (
            <li key={s.slug} className="min-w-0 flex-1">
              <Link href={`/journeys/${slug}/${s.slug}`} aria-current={s.slug === station ? "step" : undefined} title={s.title} className="group block pb-1 pt-2">
                <span
                  aria-hidden
                  className={`block h-3 border-2 border-edge group-hover:bg-tile ${s.slug === station ? "bg-now" : i < index ? "bg-edge" : "bg-pane"}`}
                />
                <span className="mt-1 hidden truncate text-xs group-hover:underline md:block">{s.title}</span>
                <span className="sr-only md:hidden">{s.title}</span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <header className="mt-6">
        <h1 className="text-3xl sm:text-4xl">{current?.title ?? "\u00a0"}</h1>
        <p className="mt-3 max-w-[58ch]">{current?.summary ?? "\u00a0"}</p>
        {ASK_ON && current && (
          <Link
            href={`/ask?q=${encodeURIComponent(`What happens in the ${current.title} step, and why does it matter?`)}`}
            className="mt-3 inline-block text-sm underline"
          >
            Ask about this step
          </Link>
        )}
      </header>

      {error ? (
        <StationLayout
          narration={narration}
          scene={
            <ScenePlaceholder>
              <div className="space-y-3">
                <p role="alert" className="text-sm text-look">
                  {error.message}
                </p>
                <p className="text-xs text-soft">The explanation beside this still works without it.</p>
                <button
                  type="button"
                  onClick={() => {
                    void journey.refetch();
                    void data.refetch();
                  }}
                  className="chip"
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

      <footer className="mt-12 flex items-center justify-between gap-4 border-t-4 border-edge pt-5">
        <Link href={previous ? `/journeys/${slug}/${previous.slug}` : `/journeys/${slug}`} className="btn">
          Back
        </Link>
        {next ? (
          <Link href={`/journeys/${slug}/${next.slug}`} className="btn btn-main">
            Next: {next.title}
          </Link>
        ) : (
          index >= 0 && (
            <Link href="/journeys" className="btn btn-main">
              See the other machines
            </Link>
          )
        )}
      </footer>
    </div>
  );
}
