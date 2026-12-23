import type { ReactNode } from "react";

/** The math and the real code behind a station, folded away until someone wants it. */
export function GoDeeper({ children }: { children: ReactNode }) {
  return (
    <details className="group mt-8 bg-pane ">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-ink hover:bg-tile hover:text-tile-ink [&::-webkit-details-marker]:hidden">
        <span>
          Go deeper <span className="font-normal text-soft">into the math and the code</span>
        </span>
        <span aria-hidden className="transition group-open:rotate-90">
          ▸
        </span>
      </summary>
      <div className="border-t border-side px-5 pb-5">{children}</div>
    </details>
  );
}
