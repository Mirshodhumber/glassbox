import type { ReactNode } from "react";

/** What to notice in the station's scene. */
export function LookFor({ children }: { children: ReactNode }) {
  return (
    <aside aria-label="What to look for" className="mt-6 border-4 border-edge bg-pane px-4 py-3">
      <p className="font-semibold">What to look for</p>
      <div className="mt-1 text-sm [&_li]:mt-1.5 [&_ul]:my-0">{children}</div>
    </aside>
  );
}
