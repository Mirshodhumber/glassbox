import { ContributionBars } from "@/components/charts/ContributionBars";
import type { PredictionInsight } from "@/lib/insights";
import { formatMoney } from "@/lib/format";

/** The model's answer for the example neighbourhood, and how much each feature moved it. */
export function PredictionCard({ insight, title }: { insight: PredictionInsight | null; title?: string }) {
  return (
    <section className="bg-pane p-5">
      <h3 className="text-lg">Prediction: {title ?? "a typical neighbourhood"}</h3>
      {insight ? (
        <>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-ink">{formatMoney(insight.price)}</p>
          <p className="mt-1 mb-4 text-xs text-soft">
            Median home value (1990 dollars). Starts from an all-average neighbourhood (
            {formatMoney(insight.baseline)}), then each feature adds or subtracts:
          </p>
          <ContributionBars contributions={insight.contributions} />
        </>
      ) : (
        <p className="mt-3 text-sm text-soft">Appears when the model has finished training.</p>
      )}
    </section>
  );
}
