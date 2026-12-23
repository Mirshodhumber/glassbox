"use client";

import type { CleanStation } from "@glassbox/api-client";
import { type ReactNode, useMemo, useState } from "react";

import { GeoMap } from "@/components/charts/GeoMap";
import { HistogramChart } from "@/components/charts/HistogramChart";
import { Scene3D } from "@/components/scene/Scene3D";
import { CleanScene } from "@/components/scene/scenes";
import { describeClean } from "@/lib/describe";
import { formatCompactMoney } from "@/lib/format";

import { Panel, Stat } from "../Panel";
import { StationLayout } from "../StationLayout";

type Rule = { title: string; hsl: [number, number, number] };

const RULES: Record<string, Rule> = {
  drop_capped_prices: { title: "Capped prices", hsl: [336, 0.75, 0.6] },
  drop_implausible_rooms: { title: "Implausible rooms", hsl: [44, 1, 0.55] },
  drop_implausible_occupancy: { title: "Implausible occupancy", hsl: [160, 0.4, 0.88] },
};
const TITLES = Object.fromEntries(Object.entries(RULES).map(([name, rule]) => [name, rule.title]));
const RULE_HSL = Object.fromEntries(Object.entries(RULES).map(([name, rule]) => [name, rule.hsl]));
const css = ([h, s, l]: [number, number, number]) => `hsl(${h} ${s * 100}% ${l * 100}%)`;

function RuleToggles({ data, applied, toggle }: { data: CleanStation; applied: ReadonlySet<string>; toggle: (rule: string) => void }) {
  const shown = (rule: string) => data.points.filter((p) => p.removed_by === rule).length;
  return (
    <div>
      <p className="text-xs text-soft">Apply each rule to remove its rows:</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {data.rules.map((rule) => {
          const on = applied.has(rule.name);
          const style = RULES[rule.name];
          return (
            <li key={rule.name}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(rule.name)}
                className="chip"
              >
                <span aria-hidden className="mr-2 inline-block size-3 border border-ink" style={{ background: style ? css(style.hsl) : undefined }} />
                {style?.title ?? rule.name}
                <span className="tabular-nums text-soft">−{rule.removed.toLocaleString("en-US")}</span>
                <span className="sr-only">
                  rows; {shown(rule.name)} shown{on ? ", applied" : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function CleanView({ data, narration }: { data: CleanStation; narration: ReactNode }) {
  const removed = data.rows_before - data.rows_after;
  const [applied, setApplied] = useState<ReadonlySet<string>>(new Set());
  const toggle = (rule: string) =>
    setApplied((current) => {
      const next = new Set(current);
      if (!next.delete(rule)) next.add(rule);
      return next;
    });
  const remaining = useMemo(
    () => data.points.filter((p) => !(p.removed_by && applied.has(p.removed_by))),
    [data.points, applied],
  );

  const scene = (
    <Scene3D
      label="Which rows each rule removes"
      description={`${describeClean(data.points, applied, TITLES)} Every rule's removed rows are shown (up to 200 each), with a random sample of kept rows.`}
      fallback={<GeoMap points={remaining} />}
      controls={<RuleToggles data={data} applied={applied} toggle={toggle} />}
      scene={(view) => <CleanScene points={data.points} applied={applied} ruleHsl={RULE_HSL} view={view} />}
    />
  );

  return (
    <StationLayout scene={scene} narration={narration}>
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

        <Panel title="Each rule, in the order it ran" note="Every rule records how many rows it removed, the same numbers a live run shows as steps.">
          <ol className="space-y-4">
            {data.rules.map((rule, i) => (
              <li key={rule.name} className="grid gap-2 sm:grid-cols-[2rem_1fr_7rem]">
                <span className="font-serif font-bold">{i + 1}</span>
                <div>
                  <p className="text-sm text-ink">{RULES[rule.name]?.title ?? rule.name}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-soft">{rule.description}</p>
                </div>
                <p className="text-right text-sm tabular-nums text-look">−{rule.removed.toLocaleString("en-US")} rows</p>
              </li>
            ))}
          </ol>
        </Panel>

        <div className="grid gap-6 md:grid-cols-2">
          <Panel title="Prices before cleaning" note="The spike on the right is the census cap: every price above $500,000 was written as $500,001.">
            <HistogramChart histogram={data.price_before} label="House prices before cleaning" format={formatCompactMoney} height={110} tone="second" />
          </Panel>
          <Panel title="Prices after cleaning" note="The spike is gone; what remains are prices we actually know.">
            <HistogramChart histogram={data.price_after} label="House prices after cleaning" format={formatCompactMoney} height={110} tone="main" />
          </Panel>
        </div>
      </div>
    </StationLayout>
  );
}
