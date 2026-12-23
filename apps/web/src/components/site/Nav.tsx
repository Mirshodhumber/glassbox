import Link from "next/link";

import { ASK_ON, GITHUB_URL, TAGLINE } from "@/lib/site";

export function Nav({ tagline = false }: { tagline?: boolean }) {
  return (
    <header className="mx-auto flex w-full max-w-[1240px] flex-wrap items-baseline gap-x-6 gap-y-1 px-4 pb-1 pt-4 sm:px-6 sm:pt-5">
      <Link href="/" className="font-serif text-2xl font-bold">
        Glassbox
      </Link>
      {tagline && <p className="order-last w-full text-sm text-soft sm:order-none sm:w-auto sm:text-base">{TAGLINE}</p>}
      <nav aria-label="Site" className="ml-auto flex flex-wrap gap-x-5 text-sm sm:text-base">
        <Link href="/journeys" className="py-2 hover:underline">
          Other machines
        </Link>
        {ASK_ON && (
          <Link href="/ask" className="py-2 hover:underline">
            Ask
          </Link>
        )}
        <Link href="/engineers" className="py-2 hover:underline">
          For engineers
        </Link>
        <a href={GITHUB_URL} className="hidden py-2 hover:underline sm:inline">
          GitHub
        </a>
      </nav>
    </header>
  );
}
