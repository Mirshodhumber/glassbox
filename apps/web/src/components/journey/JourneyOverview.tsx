"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { fetchJourney, JOURNEY_META } from "@/lib/journeys";

/** A machine's front page: what it does, its steps in order, and what it learned from. */
export function JourneyOverview({ slug }: { slug: string }) {
  const { data: journey, error } = useQuery({ queryKey: ["journey", slug], queryFn: () => fetchJourney(slug) });

  if (error) {
    return (
      <p role="alert" className="mx-auto mt-16 max-w-xl border-2 border-look bg-tile p-4 text-sm">
        {error.message}
      </p>
    );
  }

  const first = journey?.stations[0];
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
      <h1 className="text-4xl sm:text-5xl">{JOURNEY_META[slug]?.title ?? journey?.title ?? "Loading…"}</h1>
      {journey && <p className="mt-4 max-w-[58ch]">{journey.summary}</p>}
      {first && (
        <Link href={`/journeys/${slug}/${first.slug}`} className="btn btn-main mt-6">
          Open it up
        </Link>
      )}

      <ol className="mt-10 border-t-4 border-edge">
        {(journey?.stations ?? []).map((station) => (
          <li key={station.slug} className="border-b-2 border-edge last:border-b-4">
            <Link href={`/journeys/${slug}/${station.slug}`} className="group grid gap-x-6 gap-y-1 py-4 hover:bg-pane sm:grid-cols-[2rem_4fr_9fr] sm:px-4">
              <span className="font-serif text-xl font-bold max-sm:hidden">{station.order}</span>
              <span className="font-serif text-xl font-bold group-hover:underline">
                <span className="sm:hidden">{station.order}. </span>
                {station.title}
              </span>
              <span className="max-w-[58ch]">{station.summary}</span>
            </Link>
          </li>
        ))}
      </ol>

      {journey && (
        <section aria-labelledby="learned-from" className="mt-10">
          <h2 id="learned-from" className="text-2xl">
            What it learned from
          </h2>
          <p className="mt-2 max-w-[58ch]">
            <a href={journey.dataset.url} className="underline" rel="noreferrer" target="_blank">
              {journey.dataset.name}
            </a>
            , {journey.dataset.rows.toLocaleString("en-US")} rows. {journey.dataset.row_meaning}
          </p>
          <p className="mt-2 max-w-[80ch] text-sm text-soft">
            Source: {journey.dataset.source}. License: {journey.dataset.license}
          </p>
        </section>
      )}
    </div>
  );
}
