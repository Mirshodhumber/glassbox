import type { EngineRun } from "@glassbox/api-client";

const n = (v: number) => v.toLocaleString("en-US");

/** How much work the part, the token and the whole run took, measured on the server. */
export function Gauges({ run, step, part }: { run: EngineRun; step: number; part: number }) {
  const current = run.steps[step];
  const p = current.parts[part];
  const soFar = current.parts.slice(0, part + 1).reduce((sum, x) => sum + x.multiply_adds, 0);
  const total = run.steps.reduce((sum, s) => sum + s.multiply_adds, run.prefill_multiply_adds);
  return (
    <dl className="grid grid-cols-2 gap-2 text-xs">
      <div className="rounded-lg bg-white/[0.03] px-3 py-2 ring-1 ring-white/5">
        <dt className="text-zinc-500">This part</dt>
        <dd className="mt-0.5 tabular-nums text-zinc-100">{n(p.multiply_adds)} multiply-adds</dd>
      </div>
      <div className="rounded-lg bg-white/[0.03] px-3 py-2 ring-1 ring-white/5">
        <dt className="text-zinc-500">This token so far</dt>
        <dd className="mt-0.5 tabular-nums text-zinc-100">
          {n(soFar)} of {n(current.multiply_adds)}
        </dd>
      </div>
      <div className="rounded-lg bg-white/[0.03] px-3 py-2 ring-1 ring-white/5">
        <dt className="text-zinc-500">Server time, this part</dt>
        <dd className="mt-0.5 tabular-nums text-zinc-100">{p.ms < 0.01 ? "< 0.01" : p.ms.toFixed(2)} ms</dd>
      </div>
      <div className="rounded-lg bg-white/[0.03] px-3 py-2 ring-1 ring-white/5">
        <dt className="text-zinc-500">The whole run</dt>
        <dd className="mt-0.5 tabular-nums text-zinc-100">
          {n(total)} in {run.compute_ms.toFixed(0)} ms
        </dd>
      </div>
      <p className="col-span-2 text-zinc-500">
        Computed in {run.compute_ms.toFixed(0)} ms on the server, replayed slowly here so you can follow it.
      </p>
    </dl>
  );
}
