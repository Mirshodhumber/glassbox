"use client";

import type { StationData } from "@glassbox/api-client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { ReactNode } from "react";

import { fetchJourney, fetchStation } from "@/lib/journeys";

import { CleanView } from "./stations/CleanView";
import { DataView } from "./stations/DataView";
import { EvaluateView } from "./stations/EvaluateView";
import { FeaturesView } from "./stations/FeaturesView";
import { PredictView } from "./stations/PredictView";
import { TrainView } from "./stations/TrainView";

function StationBody({ data }: { data: StationData }) {
  switch (data.kind) {
    case "data":
      return <DataView data={data} />;
    case "clean":
      return <CleanView data={data} />;
    case "features":
      return <FeaturesView data={data} />;
    case "train":
      return <TrainView data={data} />;
    case "evaluate":
      return <EvaluateView data={data} />;
    case "predict":
      return <PredictView data={data} />;
  }
}

function Skeleton() {
  return (
    <div aria-hidden className="grid animate-pulse gap-6 lg:grid-cols-2">
      <div className="h-72 rounded-2xl bg-white/[0.04]" />
      <div className="h-72 rounded-2xl bg-white/[0.04]" />
    </div>
  );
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
      </header>

      {narration && <div className="narration mt-8 max-w-2xl">{narration}</div>}

      <div className="mt-8">
        {error ? (
          <p role="alert" className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-200 ring-1 ring-rose-400/20">
            {error.message}
          </p>
        ) : data.data ? (
          <StationBody data={data.data} />
        ) : (
          <Skeleton />
        )}
      </div>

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
