"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { fetchJourney, JOURNEY_META } from "@/lib/journeys";

export function JourneyOverview({ slug }: { slug: string }) {
  const { data: journey, error } = useQuery({ queryKey: ["journey", slug], queryFn: () => fetchJourney(slug) });

  if (error) {
    return (
      <p role="alert" className="mx-auto mt-16 max-w-xl rounded-xl bg-rose-500/10 p-4 text-sm text-rose-200 ring-1 ring-rose-400/20">
        {error.message}
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-14">
      <p className="text-sm font-medium text-violet-300">Journey {JOURNEY_META[slug]?.number ?? ""}</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight text-zinc-50">{journey?.title ?? JOURNEY_META[slug]?.title ?? "Loading…"}</h1>
      {journey && <p className="mt-4 max-w-2xl text-lg leading-relaxed text-zinc-400">{journey.summary}</p>}

      {journey && (
        <dl className="mt-10 grid gap-4 rounded-2xl bg-zinc-900/60 p-5 text-sm ring-1 ring-white/10 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-zinc-500">Dataset</dt>
            <dd className="mt-1 text-zinc-200">
              <a href={journey.dataset.url} className="underline-offset-4 hover:underline" rel="noreferrer" target="_blank">
                {journey.dataset.name}
              </a>
              <span className="block text-xs text-zinc-500">{journey.dataset.source}</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Rows</dt>
            <dd className="mt-1 text-zinc-200">
              {journey.dataset.rows.toLocaleString("en-US")}
              <span className="block text-xs text-zinc-500">{journey.dataset.row_meaning}</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">License</dt>
            <dd className="mt-1 text-zinc-200">{journey.dataset.license}</dd>
          </div>
        </dl>
      )}

      <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(journey?.stations ?? []).map((station) => (
          <li key={station.slug}>
            <Link
              href={`/journeys/${slug}/${station.slug}`}
              className="group block h-full rounded-2xl bg-zinc-900/60 p-5 ring-1 ring-white/10 transition hover:bg-zinc-900 hover:ring-violet-400/40"
            >
              <span className="font-mono text-xs text-zinc-500">0{station.order}</span>
              <h2 className="mt-2 font-medium text-zinc-100 group-hover:text-violet-200">{station.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{station.summary}</p>
            </Link>
          </li>
        ))}
      </ol>

      {journey && (
        <Link
          href={`/journeys/${slug}/${journey.stations[0]?.slug ?? "data"}`}
          className="mt-10 inline-block rounded-xl bg-violet-500 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-400"
        >
          Start at station 1 →
        </Link>
      )}
    </div>
  );
}
