import type { SpanType } from "@glassbox/api-client";

import { StepKind } from "@/components/trace/StepKind";

const STEPS: { type: SpanType; name: string; text: string }[] = [
  {
    type: "retrieval",
    name: "retrieve_docs",
    text: "Finds the passages of Glassbox's own explanations closest to your question, with a BM25 keyword search.",
  },
  {
    type: "llm",
    name: "llm_call",
    text: "Sends your question and those passages to Claude, which writes the answer or asks to run a tool first.",
  },
  {
    type: "tool",
    name: "tool: …",
    text: "Runs that tool on the real trained model: a station's numbers, a training run's results, or a price broken into parts.",
  },
];

/** What happens when you ask, before you have: the same steps the live trace will show. */
export function HowItWorks() {
  return (
    <div className="bg-pane p-6">
      <p className="text-sm leading-relaxed text-soft">
        Every step the assistant takes is recorded and drawn here as it happens, in the same viewer as a training run:
      </p>
      <ol className="mt-5 space-y-4">
        {STEPS.map((step, i) => (
          <li key={step.name} className="flex gap-3">
            <span className="w-5 shrink-0 font-serif font-bold">{i + 1}</span>
            <div>
              <p className="flex items-center gap-2">
                <code className="text-sm text-ink">{step.name}</code>
                <StepKind type={step.type} />
              </p>
              <p className="mt-1 text-sm leading-relaxed text-soft">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-5 border-t border-side pt-4 text-xs leading-relaxed text-soft">
        Claude can ask for up to five rounds of tools before it must answer. When it is done, the whole trace is saved, so the answer can be
        replayed step by step, with what went in and came out of each one and what it cost.
      </p>
    </div>
  );
}
