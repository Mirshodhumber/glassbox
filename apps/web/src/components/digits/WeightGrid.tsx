type Props = {
  /** Nine weights, row by row. */
  weights: number[];
  /** The largest absolute weight across the filters shown together, so their colours compare. */
  scale: number;
  label: string;
  className?: string;
};

const signed = (w: number) => `${w < 0 ? "−" : "+"}${Math.abs(w).toFixed(2)}`;

/**
 * A 3x3 filter: violet squares are positive weights (ink here raises the response), cyan squares
 * negative ones (ink here lowers it). Stronger colour, bigger weight.
 */
export function WeightGrid({ weights, scale, label, className = "" }: Props) {
  const max = scale || 1;
  return (
    <svg viewBox="0 0 3 3" role="img" aria-label={label} className={`aspect-square rounded-sm ring-1 ring-white/10 ${className}`}>
      {weights.map((w, i) => {
        const strength = Math.min(Math.abs(w) / max, 1);
        return (
          <rect
            key={i}
            x={i % 3}
            y={Math.floor(i / 3)}
            width={1}
            height={1}
            className={w >= 0 ? "fill-violet-300" : "fill-cyan-300"}
            fillOpacity={0.08 + 0.92 * strength}
          >
            <title>{signed(w)}</title>
          </rect>
        );
      })}
    </svg>
  );
}

/** The largest absolute weight in a set of filters. */
export function weightScale(filters: number[][]): number {
  return Math.max(...filters.flat().map(Math.abs), 1e-9);
}
