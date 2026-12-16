import type { LossPoint } from "@/lib/insights";

const W = 320;
const H = 120;
const PAD = 8;

/** Training error per epoch — drawn from the real epoch spans as they arrive. */
export function LossChart({ points, totalEpochs }: { points: LossPoint[]; totalEpochs: number }) {
  const maxLoss = Math.max(...points.map((p) => p.loss), 1e-9);
  const x = (epoch: number) => PAD + ((epoch - 1) / Math.max(totalEpochs - 1, 1)) * (W - 2 * PAD);
  const y = (loss: number) => H - PAD - (loss / maxLoss) * (H - 2 * PAD);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.epoch).toFixed(1)},${y(p.loss).toFixed(1)}`).join(" ");
  const last = points.at(-1);

  return (
    <figure className="rounded-2xl bg-zinc-900/60 p-5 ring-1 ring-white/10">
      <figcaption className="flex items-baseline justify-between text-sm">
        <span className="font-medium text-zinc-200">Training error</span>
        <span className="tabular-nums text-xs text-zinc-400">
          {last ? `epoch ${last.epoch} · ${last.loss.toFixed(3)}` : "waiting…"}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-32 w-full" role="img" aria-label="Loss falling as the model trains">
        <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} className="stroke-white/10" />
        {points.length > 1 && <path d={path} fill="none" strokeWidth={2.5} strokeLinecap="round" className="stroke-violet-400" />}
        {points.map((p) => (
          <circle key={p.epoch} cx={x(p.epoch)} cy={y(p.loss)} r={3} className="fill-violet-300" />
        ))}
      </svg>
      <p className="mt-2 text-xs leading-relaxed text-zinc-500">
        Each dot is a recorded epoch. Lower means the model&apos;s guesses are closer to the real prices.
      </p>
    </figure>
  );
}
