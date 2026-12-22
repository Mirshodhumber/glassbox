/** Colour for one number: violet for positive, cyan for negative, stronger the larger it is. */
export function cellColour(value: number, scale: number): string {
  const strength = Math.min(1, Math.abs(value) / (scale || 1));
  const alpha = (0.08 + 0.92 * strength).toFixed(3);
  return value >= 0 ? `rgba(167, 139, 250, ${alpha})` : `rgba(34, 211, 238, ${alpha})`;
}

const largest = (values: number[]) => Math.max(...values.map(Math.abs), 1e-9);

type Props = {
  values: number[];
  /** The same numbers before this part, to outline the ones that changed most. */
  previous?: number[] | null;
  label: string;
  /** Use one scale across several strips so their colours compare. */
  scale?: number;
  size?: "sm" | "md";
};

/** A token's numbers as a row of coloured cells: the clearest way to see 64 numbers at once. */
export function VectorStrip({ values, previous, label, scale, size = "md" }: Props) {
  const s = scale ?? largest(values);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const height = size === "sm" ? "h-2" : "h-5";
  return (
    <div role="img" aria-label={`${label}: ${values.length} numbers from ${min.toFixed(2)} to ${max.toFixed(2)}`} className="flex w-full gap-px">
      {values.map((v, i) => {
        const changed = previous && Math.abs(v - previous[i]) >= 0.25 * s;
        return (
          <span
            key={i}
            title={size === "md" ? `#${i + 1}: ${v.toFixed(4)}` : undefined}
            className={`${height} min-w-0 flex-1 rounded-[2px] ${changed ? "ring-1 ring-amber-300/80" : ""}`}
            style={{ backgroundColor: cellColour(v, s) }}
          />
        );
      })}
    </div>
  );
}

export function vectorStats(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return { min: Math.min(...values), max: Math.max(...values), mean };
}
