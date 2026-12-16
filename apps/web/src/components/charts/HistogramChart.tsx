import { histogramBars, type Histogram } from "@/lib/charts";
import { formatNumber } from "@/lib/format";

type Props = {
  histogram: Histogram;
  label: string;
  /** Formats the bin edges shown under the chart and in each bar's tooltip. */
  format?: (value: number) => string;
  className?: string;
  tone?: "violet" | "cyan" | "emerald";
  height?: number;
};

const TONES = { violet: "fill-violet-400/80", cyan: "fill-cyan-300/80", emerald: "fill-emerald-400/80" };

/** A histogram drawn from the API's bins; hovering a bar shows its range and count. */
export function HistogramChart({ histogram, label, format = formatNumber, className, tone = "violet", height = 64 }: Props) {
  const width = 240;
  const bars = histogramBars(histogram, width, height);
  const first = histogram.edges[0];
  const last = histogram.edges.at(-1);
  return (
    <figure className={className}>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ height }} role="img" aria-label={label} preserveAspectRatio="none">
        {bars.map((bar) => (
          <rect key={bar.x} x={bar.x + 0.5} y={bar.y} width={Math.max(bar.width - 1, 0.5)} height={bar.height} className={TONES[tone]}>
            <title>{`${format(bar.from)} – ${format(bar.to)}: ${bar.count.toLocaleString("en-US")}`}</title>
          </rect>
        ))}
      </svg>
      {first !== undefined && last !== undefined && (
        <figcaption className="mt-1 flex justify-between text-[10px] tabular-nums text-zinc-500">
          <span>{format(first)}</span>
          <span>{format(last)}</span>
        </figcaption>
      )}
    </figure>
  );
}
