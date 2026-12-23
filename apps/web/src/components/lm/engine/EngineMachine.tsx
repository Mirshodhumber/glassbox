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
  if (part.key === "scores") return <p className="truncate text-xs text-soft">top: {showToken(step.top[0].text, step.top[0].id)}</p>;
  return <p className="truncate text-xs text-ink">{showToken(step.picked.text, step.picked.id)}</p>;
}

/**
 * The engine as a machine: four columns of parts, compact on phones so the controls stay near. The part
 * being shown is yellow; parts already run are white, parts still to come are plain.
 */
export function EngineMachine({ step, active, onSelect }: Props) {
  return (
    <div className="grid grid-cols-4 gap-1.5 sm:gap-2" data-testid="engine-machine">
      {GROUPS.map(({ group, title }) => (
        <section key={group} aria-label={title} className="min-w-0 border-2 border-side p-1 sm:p-2">
          <h4 className="truncate px-1 pb-1.5 text-xs text-soft">{title}</h4>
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
                    className={`w-full rounded-md px-1.5 py-1.5 text-left ring-1 transition sm:px-2 ${
                      state === "active"
                        ? "bg-now ring-ink"
                        : state === "done"
                          ? "bg-tile ring-edge"
                          : "ring-side hover:bg-tile"
                    }`}
                  >
                    <span className="block text-xs leading-tight text-ink sm:mb-1 sm:truncate sm:text-xs">{machineLabel(part.key)}</span>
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
