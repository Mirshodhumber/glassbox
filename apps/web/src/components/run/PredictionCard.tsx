import type { PredictionInsight } from "@/lib/insights";
import { formatFeature, formatMoney } from "@/lib/format";

/** The model's answer for one house, and how much each feature pushed the price up or down. */
export function PredictionCard({ insight }: { insight: PredictionInsight | null }) {
  const maxAbs = Math.max(...(insight?.contributions.map((c) => Math.abs(c.value)) ?? [1]), 1);
  return (
    <section className="rounded-2xl bg-zinc-900/60 p-5 ring-1 ring-white/10">
      <h3 className="text-sm font-medium text-zinc-200">Prediction: 120 m², 4 rooms, 10 years old</h3>
      {insight ? (
        <>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-emerald-300">{formatMoney(insight.price)}</p>
          <p className="mt-1 text-xs text-zinc-500">
            Starts from the average house ({formatMoney(insight.baseline)}), then each feature adds or subtracts:
          </p>
          <ul className="mt-4 space-y-2">
            {insight.contributions.map(({ feature, value }) => (
              <li key={feature} className="grid grid-cols-[6.5rem_1fr_5.5rem] items-center gap-3 text-xs">
                <span className="text-zinc-400">{formatFeature(feature)}</span>
                <span className="relative h-2 rounded-full bg-white/5">
                  <span
                    className={`absolute inset-y-0 rounded-full ${value >= 0 ? "left-1/2 bg-emerald-400" : "right-1/2 bg-rose-400"}`}
                    style={{ width: `${(Math.abs(value) / maxAbs) * 50}%` }}
                  />
                </span>
                <span className={`text-right tabular-nums ${value >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                  {value >= 0 ? "+" : "−"}
                  {formatMoney(Math.abs(value))}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-3 text-sm text-zinc-500">Appears when the model has finished training.</p>
      )}
    </section>
  );
}
