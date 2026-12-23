import type { ReactNode } from "react";

/** One chart or table, with its title and what it shows. */
export function Panel({ title, note, children, className = "" }: { title: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 bg-pane p-5 ${className}`}>
      <h3 className="text-lg">{title}</h3>
      {note && <p className="mt-1 max-w-[70ch] text-xs text-soft">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border-t-4 border-edge pt-2">
      <dt className="text-xs text-soft">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-soft">{hint}</dd>}
    </div>
  );
}
