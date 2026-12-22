import type { ReactNode } from "react";

type Props = {
  /** The station's 3D scene (or its stand-in), kept in view while the narration scrolls. */
  scene: ReactNode;
  narration: ReactNode;
  /** The station's charts and tables. */
  children?: ReactNode;
  /** For a scene too big for a side column: it spans the page, and the narration follows below. */
  wide?: boolean;
};

/** Scene on the left, narration on the right; on narrow screens, one above the other. */
export function StationLayout({ scene, narration, children, wide = false }: Props) {
  return (
    <>
      {wide ? (
        <>
          <div className="mt-8">{scene}</div>
          <div className="narration mt-12 max-w-3xl">{narration}</div>
        </>
      ) : (
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          {/* Sticky only while it fits: a scene with many controls scrolls inside its column instead of hiding them. */}
          <div className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">{scene}</div>
          <div className="narration">{narration}</div>
        </div>
      )}
      {children && (
        <section aria-labelledby="numbers-heading" className="mt-14">
          <h2 id="numbers-heading" className="text-lg font-semibold text-zinc-100">
            The numbers
          </h2>
          <p className="mt-1 text-sm text-zinc-500">The same data as charts and tables.</p>
          <div className="mt-6">{children}</div>
        </section>
      )}
    </>
  );
}
