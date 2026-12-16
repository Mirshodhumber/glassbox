import type { ReactNode } from "react";

/** The math and the real code behind a station, folded away until someone wants it. */
export function GoDeeper({ children }: { children: ReactNode }) {
  return (
    <details className="group mt-8 rounded-2xl bg-zinc-900/60 ring-1 ring-white/10 open:ring-violet-400/30">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 text-sm font-semibold text-zinc-100 hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
        <span>
          Go deeper <span className="font-normal text-zinc-400">· the math and the code</span>
        </span>
        <span aria-hidden className="text-violet-300 transition group-open:rotate-90">
          ▸
        </span>
      </summary>
      <div className="border-t border-white/5 px-5 pb-5">{children}</div>
    </details>
  );
}
