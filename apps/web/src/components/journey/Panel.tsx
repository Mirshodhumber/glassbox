import type { ReactNode } from "react";

/** The card every station view is built from. */
export function Panel({ title, note, children, className = "" }: { title: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-zinc-900/60 p-5 ring-1 ring-white/10 ${className}`}>
      <h3 className="text-sm font-medium text-zinc-200">{title}</h3>
      {note && <p className="mt-1 text-xs leading-relaxed text-zinc-500">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-white/[0.03] px-4 py-3 ring-1 ring-white/5">
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums text-zinc-100">{value}</dd>
      {hint && <dd className="mt-0.5 text-xs text-zinc-500">{hint}</dd>}
    </div>
  );
}
