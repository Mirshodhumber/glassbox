import { formatFeature, formatMoney } from "@/lib/format";

export type Contribution = { feature: string; value: number };

/** How many dollars each feature pushed a prediction up (green) or down (red), biggest first. */
export function ContributionBars({ contributions }: { contributions: Contribution[] }) {
  const sorted = [...contributions].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const maxAbs = Math.max(...sorted.map((c) => Math.abs(c.value)), 1);
  return (
    <ul className="space-y-2">
      {sorted.map(({ feature, value }) => (
        <li key={feature} className="grid grid-cols-[9.5rem_1fr_5.5rem] items-center gap-3 text-xs">
          <span className="truncate text-zinc-400">{formatFeature(feature)}</span>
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
  );
}
