import type { CleanStation } from "@glassbox/api-client";

import { HistogramChart } from "@/components/charts/HistogramChart";
import { formatCompactMoney } from "@/lib/format";

import { Panel, Stat } from "../Panel";

const RULE_TITLES: Record<string, string> = {
  drop_capped_prices: "Drop capped prices",
  drop_implausible_rooms: "Drop implausible room counts",
  drop_implausible_occupancy: "Drop implausible occupancy",
};

export function CleanView({ data }: { data: CleanStation }) {
  const removed = data.rows_before - data.rows_after;
  return (
    <div className="space-y-6">
      <dl className="grid gap-4 sm:grid-cols-3">
        <Stat label="Rows before" value={data.rows_before.toLocaleString("en-US")} />
        <Stat
          label="Rows removed"
          value={removed.toLocaleString("en-US")}
          hint={`${((removed / data.rows_before) * 100).toFixed(1)}% of the data`}
        />
        <Stat label="Rows kept" value={data.rows_after.toLocaleString("en-US")} />
      </dl>

      <Panel title="Each rule, in the order it ran" note="Every rule records how many rows it removed — the same numbers a live run shows as steps.">
        <ol className="space-y-4">
          {data.rules.map((rule, i) => (
            <li key={rule.name} className="grid gap-2 sm:grid-cols-[2rem_1fr_7rem]">
              <span className="font-mono text-xs text-zinc-500">0{i + 1}</span>
              <div>
                <p className="text-sm text-zinc-200">{RULE_TITLES[rule.name] ?? rule.name}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{rule.description}</p>
              </div>
              <p className="text-right text-sm tabular-nums text-rose-300">−{rule.removed.toLocaleString("en-US")} rows</p>
            </li>
          ))}
        </ol>
      </Panel>

      <div className="grid gap-6 md:grid-cols-2">
        <Panel title="Prices before cleaning" note="The spike on the right is the census cap: every price above $500,000 was written as $500,001.">
          <HistogramChart histogram={data.price_before} label="House prices before cleaning" format={formatCompactMoney} height={110} tone="cyan" />
        </Panel>
        <Panel title="Prices after cleaning" note="The spike is gone; what remains are prices we actually know.">
          <HistogramChart histogram={data.price_after} label="House prices after cleaning" format={formatCompactMoney} height={110} tone="emerald" />
        </Panel>
      </div>
    </div>
  );
}
