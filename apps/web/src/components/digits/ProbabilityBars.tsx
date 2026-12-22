type Props = {
  probabilities: number[];
  predicted: number;
  /** The digit the writer meant, when it is known. */
  label?: number;
  className?: string;
};

/** The ten softmax outputs as bars, the winner highlighted. */
export function ProbabilityBars({ probabilities, predicted, label, className = "" }: Props) {
  return (
    <ol aria-label="How sure the network is about each digit" className={`grid grid-cols-10 items-end gap-1.5 ${className}`}>
      {probabilities.map((p, digit) => {
        const winner = digit === predicted;
        return (
          <li key={digit} aria-current={winner ? "true" : undefined} className="flex flex-col items-center gap-1">
            <span className={`text-[10px] tabular-nums ${winner ? "text-violet-200" : "text-zinc-500"}`}>
              {(p * 100).toFixed(p >= 0.995 || p < 0.001 ? 0 : 1)}%
            </span>
            <span className="flex h-20 w-full items-end rounded-sm bg-white/[0.03]">
              <span
                aria-hidden
                className={`w-full rounded-sm ${winner ? "bg-violet-400" : "bg-zinc-600"}`}
                style={{ height: `${Math.max(p * 100, 1.5)}%` }}
              />
            </span>
            <span className={`font-mono text-sm ${winner ? "font-semibold text-zinc-50" : "text-zinc-400"}`}>
              {digit}
              {label === digit && <span className="sr-only"> (the digit meant)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
