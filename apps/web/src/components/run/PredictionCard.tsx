import { ContributionBars } from "@/components/charts/ContributionBars";
import type { PredictionInsight } from "@/lib/insights";
import { formatMoney } from "@/lib/format";

/** The model's answer for the example neighbourhood, and how much each feature moved it. */
export function PredictionCard({ insight, title }: { insight: PredictionInsight | null; title?: string }) {
  return (
    <section className="rounded-2xl bg-zinc-900/60 p-5 ring-1 ring-white/10">
      <h3 className="text-sm font-medium text-zinc-200">Prediction: {title ?? "a typical neighbourhood"}</h3>
      {insight ? (
        <>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-emerald-300">{formatMoney(insight.price)}</p>
          <p className="mt-1 mb-4 text-xs text-zinc-500">
            Median home value (1990 dollars). Starts from an all-average neighbourhood (
            {formatMoney(insight.baseline)}), then each feature adds or subtracts:
          </p>
          <ContributionBars contributions={insight.contributions} />
        </>
      ) : (
        <p className="mt-3 text-sm text-zinc-500">Appears when the model has finished training.</p>
      )}
    </section>
  );
}
