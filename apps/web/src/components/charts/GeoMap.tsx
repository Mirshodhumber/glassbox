import { extent, linearScale, priceColor } from "@/lib/charts";
import { formatCompactMoney } from "@/lib/format";

type GeoPoint = { longitude: number; latitude: number; value: number };

const W = 360;
const H = 380;
const PAD = 10;

/** Neighbourhoods placed by longitude and latitude and coloured by price: California's outline emerges from the data. */
export function GeoMap({ points }: { points: GeoPoint[] }) {
  const lon = extent(points.map((p) => p.longitude));
  const lat = extent(points.map((p) => p.latitude));
  const [low, high] = extent(points.map((p) => p.value));
  // Keep degrees roughly square (1° of longitude is ~0.8° of latitude at 37°N).
  const span = Math.max((lon[1] - lon[0]) * 0.8, lat[1] - lat[0]);
  const cx = (lon[0] + lon[1]) / 2;
  const cy = (lat[0] + lat[1]) / 2;
  const x = linearScale([cx - span / 1.6, cx + span / 1.6], [PAD, W - PAD]);
  const y = linearScale([cy - span / 2, cy + span / 2], [H - PAD, PAD]);
  const sorted = [...points].sort((a, b) => a.value - b.value); // expensive dots on top

  return (
    <figure className="mx-auto w-full max-w-md">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Map of California neighbourhoods coloured by median house value">
        {sorted.map((p, i) => (
          <circle key={i} cx={x(p.longitude)} cy={y(p.latitude)} r={1.8} fill={priceColor(p.value, low, high)} fillOpacity={0.8} />
        ))}
      </svg>
      <figcaption className="mt-2 flex items-center gap-3 text-xs text-zinc-500">
        <span className="tabular-nums">{formatCompactMoney(low)}</span>
        <span
          aria-hidden
          className="h-2 flex-1 rounded-full"
          style={{ background: `linear-gradient(to right, ${priceColor(low, low, high)}, ${priceColor((low + high) / 2, low, high)}, ${priceColor(high, low, high)})` }}
        />
        <span className="tabular-nums">{formatCompactMoney(high)}</span>
      </figcaption>
    </figure>
  );
}
