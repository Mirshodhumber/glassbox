import type { LossPoint } from "@/lib/insights";

const W = 320;
const H = 120;
const PAD = 8;

type Props = {
  points: LossPoint[];
  /** Where the x axis ends: the planned epochs, or batches. */
  total: number;
  /** What one step along the x axis is. */
  unit?: "epoch" | "batch";
  /** Draw a dot per point: right for a handful of recorded epochs, wrong for hundreds. */
  dots?: boolean;
  caption?: string;
  /** What the label says when there are no points yet. */
  empty?: string;
};

function pathFor(points: { x: number; y: number }[]): string {
  return points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

/** Training (solid) and validation (dashed) error per epoch, from real run data. */
export function LossChart({ points, total, unit = "epoch", dots = true, caption, empty = "waiting…" }: Props) {
  const maxLoss = Math.max(...points.flatMap((p) => [p.loss, p.val ?? 0]), 1e-9);
  const x = (at: number) => PAD + ((at - 1) / Math.max(total - 1, 1)) * (W - 2 * PAD);
  const y = (loss: number) => H - PAD - (loss / maxLoss) * (H - 2 * PAD);
  const train = points.map((p) => ({ x: x(p.at), y: y(p.loss) }));
  const val = points.flatMap((p) => (p.val === undefined ? [] : [{ x: x(p.at), y: y(p.val) }]));
  const last = points.at(-1);

  return (
    <figure className="rounded-2xl bg-zinc-900/60 p-5 ring-1 ring-white/10">
      <figcaption className="flex items-baseline justify-between gap-4 text-sm">
        <span className="font-medium text-zinc-200">Error during training</span>
        <span className="tabular-nums text-xs text-zinc-400">
          {last ? `${unit} ${last.at.toLocaleString("en-US")} · ${last.loss.toFixed(3)}` : empty}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-32 w-full" role="img" aria-label="Error falling as the model trains">
        <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} className="stroke-white/10" />
        {val.length > 1 && (
          <path d={pathFor(val)} fill="none" strokeWidth={2} strokeDasharray="4 4" className="stroke-cyan-300/80" />
        )}
        {train.length > 1 && (
          <path d={pathFor(train)} fill="none" strokeWidth={2.5} strokeLinecap="round" className="stroke-violet-400" />
        )}
        {dots && train.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={3} className="fill-violet-300" />)}
      </svg>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
        <span>
          <span aria-hidden className="mr-1.5 inline-block h-0.5 w-4 bg-violet-400 align-middle" />
          training data
        </span>
        <span>
          <span aria-hidden className="mr-1.5 inline-block w-4 border-t-2 border-dashed border-cyan-300/80 align-middle" />
          unseen test data
        </span>
      </p>
      <p className="mt-2 text-xs leading-relaxed text-zinc-500">
        {caption ??
          "Mean squared error on standardised prices. Lower means guesses closer to real prices; if the dashed line rose while the solid one fell, the model would be memorising."}
      </p>
    </figure>
  );
}
