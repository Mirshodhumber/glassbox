export const SPEEDS = [1, 4, 10] as const;

type Props = {
  durationMs: number;
  elapsedMs: number;
  playing: boolean;
  speed: number;
  onToggle: () => void;
  onSeek: (ms: number) => void;
  onSpeed: (speed: number) => void;
};

const chip = "rounded-lg px-2.5 py-1 text-xs tabular-nums ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400";
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

/** Play a finished run back on its recorded timing, faster if you like, or drag to any moment. */
export function ReplayBar({ durationMs, elapsedMs, playing, speed, onToggle, onSeek, onSpeed }: Props) {
  const atEnd = elapsedMs >= durationMs;
  return (
    <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 sm:w-auto sm:flex-1 sm:justify-end">
      <button type="button" onClick={onToggle} className={`${chip} w-20 text-zinc-200 ring-white/15 hover:bg-white/5`}>
        {playing ? "Pause" : atEnd ? "Replay" : "Play"}
      </button>
      <input
        type="range"
        min={0}
        max={Math.max(durationMs, 1)}
        step="any"
        value={Math.min(elapsedMs, durationMs)}
        aria-label="Moment in the run"
        aria-valuetext={`${seconds(elapsedMs)} of ${seconds(durationMs)}`}
        onChange={(e) => onSeek(Number(e.target.value))}
        className="min-w-0 flex-1 accent-violet-400 sm:max-w-64"
      />
      <span className="w-28 text-right text-xs tabular-nums text-zinc-400">
        {seconds(Math.min(elapsedMs, durationMs))} / {seconds(durationMs)}
      </span>
      <div role="group" aria-label="Replay speed" className="flex gap-1">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={speed === s}
            onClick={() => onSpeed(s)}
            className={`${chip} ${speed === s ? "bg-white/10 text-zinc-100 ring-white/25" : "text-zinc-400 ring-white/10 hover:bg-white/5"}`}
          >
            {s}×
          </button>
        ))}
      </div>
    </div>
  );
}
