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
    <figure className="bg-pane p-5">
      <figcaption className="flex items-baseline justify-between gap-4 text-sm">
        <span className="font-medium text-ink">Error during training</span>
        <span className="tabular-nums text-xs text-soft">
          {last ? `${unit} ${last.at.toLocaleString("en-US")} · ${last.loss.toFixed(3)}` : empty}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-32 w-full" role="img" aria-label="Error falling as the model trains">
        <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} className="stroke-side" />
        {val.length > 1 && (
          <path d={pathFor(val)} fill="none" strokeWidth={2} strokeDasharray="4 4" className="stroke-ink" />
        )}
        {train.length > 1 && (
          <path d={pathFor(train)} fill="none" strokeWidth={2.5} strokeLinecap="round" className="stroke-edge" />
        )}
        {dots && train.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={3} className="fill-edge" />)}
      </svg>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft">
        <span>
          <span aria-hidden className="mr-1.5 inline-block h-0.5 w-4 bg-edge align-middle" />
          training data
        </span>
        <span>
          <span aria-hidden className="mr-1.5 inline-block w-4 border-t-2 border-dashed border-edge align-middle" />
          unseen test data
        </span>
      </p>
      <p className="mt-2 text-xs leading-relaxed text-soft">
        {caption ??
          "Mean squared error on standardised prices. Lower means guesses closer to real prices; if the dashed line rose while the solid one fell, the model would be memorising."}
      </p>
    </figure>
  );
}
