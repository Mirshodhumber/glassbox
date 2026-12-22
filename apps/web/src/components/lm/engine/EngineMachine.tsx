import type { EnginePartOut, EngineStepOut } from "@glassbox/api-client";

import { showToken } from "../TokenChips";
import { type Group, groupOf, machineLabel } from "./parts";
import { VectorStrip } from "./VectorStrip";

const GROUPS: { group: Group; title: string }[] = [
  { group: "in", title: "In" },
  { group: "layer 1", title: "Layer 1" },
  { group: "layer 2", title: "Layer 2" },
  { group: "out", title: "Out" },
];

type Props = {
  step: EngineStepOut;
  active: number;
  onSelect: (part: number) => void;
};

function Readout({ part, step }: { part: EnginePartOut; step: EngineStepOut }) {
  if (part.vector) {
    // Too narrow to read on a phone, where the part's details show the same numbers full width.
    return (
      <div className="hidden sm:block">
        <VectorStrip values={part.vector} label={part.title} size="sm" />
      </div>
    );
  }
  if (part.key === "scores") return <p className="truncate font-mono text-[11px] text-zinc-400">top: {showToken(step.top[0].text, step.top[0].id)}</p>;
  return <p className="truncate font-mono text-[11px] text-amber-100">→ {showToken(step.picked.text, step.picked.id)}</p>;
}

/**
 * The engine as a machine: four columns of parts, compact on phones so the controls stay near. The part
 * being shown glows; parts already run are lit, parts still to come are dim.
 */
export function EngineMachine({ step, active, onSelect }: Props) {
  return (
    <div className="grid grid-cols-4 gap-1.5 sm:gap-2" data-testid="engine-machine">
      {GROUPS.map(({ group, title }) => (
        <section key={group} aria-label={title} className="min-w-0 rounded-xl bg-black/20 p-1 ring-1 ring-white/5 sm:p-2">
          <h4 className="truncate px-1 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-zinc-500">{title}</h4>
          <ol className="space-y-1.5">
            {step.parts.map((part, index) => {
              if (groupOf(part.key) !== group) return null;
              const state = index === active ? "active" : index < active ? "done" : "todo";
              return (
                <li key={part.key}>
                  <button
                    type="button"
                    onClick={() => onSelect(index)}
                    aria-current={state === "active" ? "step" : undefined}
                    className={`w-full rounded-lg px-1.5 py-1.5 text-left ring-1 transition sm:px-2 ${
                      state === "active"
                        ? "bg-amber-300/15 ring-amber-300/70"
                        : state === "done"
                          ? "bg-violet-500/10 ring-violet-400/20 hover:ring-violet-300/50"
                          : "opacity-45 ring-white/10 hover:opacity-80"
                    }`}
                  >
                    <span className="block text-[10px] leading-tight text-zinc-200 sm:mb-1 sm:truncate sm:text-xs">{machineLabel(part.key)}</span>
                    <Readout part={part} step={step} />
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
