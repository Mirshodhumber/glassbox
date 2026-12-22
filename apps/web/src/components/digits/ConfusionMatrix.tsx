type Props = {
  /** Rows: the digit meant. Columns: the digit the network read. */
  confusion: number[][];
  className?: string;
};

/**
 * Every test digit counted by what it was and what the network read. The diagonal is the right
 * answers; anything off it is a mistake, shaded by how often it happened for that digit.
 */
export function ConfusionMatrix({ confusion, className = "" }: Props) {
  const digits = confusion.map((_, i) => i);
  return (
    <div className={`overflow-x-auto ${className}`}>
      <table className="w-full border-separate border-spacing-0.5 text-center font-mono text-[11px] tabular-nums">
        <caption className="pb-2 text-left font-sans text-xs text-zinc-500">
          Rows: the digit meant. Columns: what the network read.
        </caption>
        <thead>
          <tr>
            <td aria-hidden />
            {digits.map((d) => (
              <th key={d} scope="col" className="pb-1 font-medium text-zinc-400">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {confusion.map((row, truth) => {
            const total = row.reduce((a, b) => a + b, 0) || 1;
            return (
              <tr key={truth}>
                <th scope="row" className="pr-1 font-medium text-zinc-400">
                  {truth}
                </th>
                {row.map((count, readAs) => {
                  const right = truth === readAs;
                  const share = count / total;
                  const opacity = count === 0 ? 0 : right ? 0.15 + 0.6 * share : Math.min(0.2 + 4 * share, 0.9);
                  return (
                    <td
                      key={readAs}
                      title={right ? `${truth} read correctly: ${count}` : `${truth} read as ${readAs}: ${count}`}
                      className={`relative h-7 min-w-7 rounded-[3px] ${count === 0 ? "text-zinc-700" : right ? "text-emerald-50" : "text-rose-50"}`}
                    >
                      <span
                        aria-hidden
                        className={`absolute inset-0 rounded-[3px] ${right ? "bg-emerald-500" : "bg-rose-500"}`}
                        style={{ opacity }}
                      />
                      <span className="relative">{count}</span>
                      {!right && count > 0 && <span className="sr-only">{` (${truth} read as ${readAs}: ${count})`}</span>}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
