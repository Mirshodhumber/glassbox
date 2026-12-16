import { extent, linearScale, ticks } from "@/lib/charts";
import { formatNumber } from "@/lib/format";

type Props = {
  points: { x: number; y: number }[];
  xLabel: string;
  yLabel: string;
  label: string;
  formatX?: (value: number) => string;
  formatY?: (value: number) => string;
  /** Draws the y = x line: where a perfect prediction would sit. */
  diagonal?: boolean;
};

const W = 360;
const H = 240;
const M = { top: 10, right: 12, bottom: 30, left: 52 };

export function ScatterChart({ points, xLabel, yLabel, label, formatX = formatNumber, formatY = formatNumber, diagonal = false }: Props) {
  const xs = extent(points.map((p) => p.x));
  const ys = extent(points.map((p) => p.y));
  const both: [number, number] = [Math.min(xs[0], ys[0]), Math.max(xs[1], ys[1])];
  const xDomain = diagonal ? both : xs;
  const yDomain = diagonal ? both : ys;
  const x = linearScale(xDomain, [M.left, W - M.right]);
  const y = linearScale(yDomain, [H - M.bottom, M.top]);

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={label}>
        {ticks(yDomain, 4).map((t) => (
          <g key={`y${t}`}>
            <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} className="stroke-white/5" />
            <text x={M.left - 6} y={y(t) + 3} textAnchor="end" className="fill-zinc-500 text-[9px] tabular-nums">
              {formatY(t)}
            </text>
          </g>
        ))}
        {ticks(xDomain, 4).map((t) => (
          <text key={`x${t}`} x={x(t)} y={H - M.bottom + 14} textAnchor="middle" className="fill-zinc-500 text-[9px] tabular-nums">
            {formatX(t)}
          </text>
        ))}
        {diagonal && (
          <line x1={x(both[0])} y1={y(both[0])} x2={x(both[1])} y2={y(both[1])} strokeDasharray="4 4" className="stroke-emerald-300/70" />
        )}
        {points.map((p, i) => (
          <circle key={i} cx={x(p.x)} cy={y(p.y)} r={1.6} className="fill-violet-300/40" />
        ))}
        <text x={(M.left + W - M.right) / 2} y={H - 4} textAnchor="middle" className="fill-zinc-400 text-[10px]">
          {xLabel}
        </text>
        <text transform={`translate(11 ${(M.top + H - M.bottom) / 2}) rotate(-90)`} textAnchor="middle" className="fill-zinc-400 text-[10px]">
          {yLabel}
        </text>
      </svg>
    </figure>
  );
}
