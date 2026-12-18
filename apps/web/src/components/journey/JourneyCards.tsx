import Link from "next/link";

import { JOURNEY_META, JOURNEYS } from "@/lib/journeys";

/** Every journey as a card: what it teaches, with what kind of data and model, and where it starts. */
export function JourneyCards() {
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {Object.entries(JOURNEY_META).map(([slug, meta]) => (
        <li key={slug}>
          <Link
            href={`/journeys/${slug}`}
            className="group block h-full rounded-2xl bg-zinc-900/60 p-6 ring-1 ring-white/10 transition hover:bg-zinc-900 hover:ring-violet-400/30"
          >
            <p className="text-xs font-medium text-violet-300">
              Journey {meta.number} <span className="text-zinc-500">· {meta.kind}</span>
            </p>
            <h3 className="mt-2 text-xl font-semibold tracking-tight text-zinc-50">{meta.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">{meta.blurb}</p>
            <p className="mt-4 text-sm text-violet-300 group-hover:underline">
              {JOURNEYS[slug]?.length ?? 6} stations →
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
