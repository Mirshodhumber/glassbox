import type { EngineRun } from "@glassbox/api-client";

const n = (v: number) => v.toLocaleString("en-US");

/** How much work the part, the token and the whole run took, as measured when it ran. */
export function Gauges({ run, step, part }: { run: EngineRun; step: number; part: number }) {
  const current = run.steps[step];
  const p = current.parts[part];
  const soFar = current.parts.slice(0, part + 1).reduce((sum, x) => sum + x.multiply_adds, 0);
  const total = run.steps.reduce((sum, s) => sum + s.multiply_adds, run.prefill_multiply_adds);
  return (
    <dl className="grid grid-cols-2 gap-2 text-xs">
      <div className="rounded-md bg-ground px-3 py-2 ring-2 ring-edge">
        <dt className="text-soft">This part</dt>
        <dd className="mt-0.5 tabular-nums text-ink">{n(p.multiply_adds)} multiply-adds</dd>
      </div>
      <div className="rounded-md bg-ground px-3 py-2 ring-2 ring-edge">
        <dt className="text-soft">This token so far</dt>
        <dd className="mt-0.5 tabular-nums text-ink">
          {n(soFar)} of {n(current.multiply_adds)}
        </dd>
      </div>
      <div className="rounded-md bg-ground px-3 py-2 ring-2 ring-edge">
        <dt className="text-soft">Time, this part</dt>
        <dd className="mt-0.5 tabular-nums text-ink">{p.ms < 0.01 ? "< 0.01" : p.ms.toFixed(2)} ms</dd>
      </div>
      <div className="rounded-md bg-ground px-3 py-2 ring-2 ring-edge">
        <dt className="text-soft">The whole run</dt>
        <dd className="mt-0.5 tabular-nums text-ink">
          {n(total)} in {run.compute_ms.toFixed(0)} ms
        </dd>
      </div>
      <p className="col-span-2 text-soft">
        {run.run_id ? "Computed on the server" : "This example was computed"} in {run.compute_ms.toFixed(0)} ms. It is replayed slowly here so you can follow it.
      </p>
    </dl>
  );
}
