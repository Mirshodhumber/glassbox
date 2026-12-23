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

const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

/** Play a finished run back on its recorded timing, faster if you like, or drag to any moment. */
export function ReplayBar({ durationMs, elapsedMs, playing, speed, onToggle, onSeek, onSpeed }: Props) {
  const atEnd = elapsedMs >= durationMs;
  return (
    <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 sm:w-auto sm:flex-1 sm:justify-end">
      <button type="button" onClick={onToggle} className="chip">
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
        className="min-w-0 flex-1 sm:max-w-64"
      />
      <span className="w-28 text-right text-xs tabular-nums text-soft">
        {seconds(Math.min(elapsedMs, durationMs))} / {seconds(durationMs)}
      </span>
      <div role="group" aria-label="Replay speed" className="flex gap-1">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={speed === s}
            onClick={() => onSpeed(s)}
            className="chip"
          >
            {s}×
          </button>
        ))}
      </div>
    </div>
  );
}
