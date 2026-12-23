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
            <span className={`text-xs tabular-nums ${winner ? "text-ink" : "text-soft"}`}>
              {(p * 100).toFixed(p >= 0.995 || p < 0.001 ? 0 : 1)}%
            </span>
            <span className="flex h-20 w-full items-end rounded-sm bg-ground">
              <span
                aria-hidden
                className={`w-full rounded-sm ${winner ? "bg-now" : "bg-edge"}`}
                style={{ height: `${Math.max(p * 100, 1.5)}%` }}
              />
            </span>
            <span className={`text-sm ${winner ? "font-semibold text-ink" : "text-soft"}`}>
              {digit}
              {label === digit && <span className="sr-only"> (the digit meant)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
