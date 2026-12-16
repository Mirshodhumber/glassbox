import type { ReactNode } from "react";

/** What to notice in the station's scene. */
export function LookFor({ children }: { children: ReactNode }) {
  return (
    <aside aria-label="What to look for" className="mt-6 rounded-xl bg-violet-500/10 px-4 py-3 ring-1 ring-violet-400/20">
      <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">What to look for</p>
      <div className="mt-1 text-sm [&_li]:mt-1.5 [&_ul]:my-0">{children}</div>
    </aside>
  );
}
