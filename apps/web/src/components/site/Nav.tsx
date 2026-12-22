import Link from "next/link";

import { ASK_ON, GITHUB_URL } from "@/lib/site";

export function Nav() {
  return (
    <header className="sticky top-0 z-20 border-b border-white/5 bg-zinc-950/70 backdrop-blur">
      <nav className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2 font-semibold tracking-tight text-zinc-100">
          <span aria-hidden className="size-5 rounded-md bg-gradient-to-br from-violet-400 to-cyan-300" />
          Glassbox
        </Link>
        <div className="flex items-center gap-3.5 whitespace-nowrap text-sm text-zinc-400 sm:gap-6">
          <Link href="/journeys" className="hover:text-zinc-100">Journeys</Link>
          {ASK_ON && <Link href="/ask" className="hover:text-zinc-100">Ask</Link>}
          <Link href="/runs" className="hover:text-zinc-100">Runs</Link>
          <Link href="/#live" className="hidden hover:text-zinc-100 sm:inline">Live demo</Link>
          <Link href="/#how" className="hidden hover:text-zinc-100 md:inline">How it works</Link>
          <a href={GITHUB_URL} className="rounded-lg px-3 py-1.5 text-zinc-200 ring-1 ring-white/10 hover:bg-white/5">
            GitHub
          </a>
        </div>
      </nav>
    </header>
  );
}
