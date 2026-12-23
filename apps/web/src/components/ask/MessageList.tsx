import Link from "next/link";

import type { Turn } from "@/lib/ask";
import { resultSummary } from "@/lib/flow";
import { formatDuration } from "@/lib/format";

import { AnswerText } from "./AnswerText";

function Thinking() {
  return (
    <p className="flex items-center gap-2 text-sm text-soft">
      <span aria-hidden className="flex gap-1">
        {[0, 150, 300].map((delay) => (
          <span key={delay} className="size-1.5 animate-bounce rounded-full bg-edge" style={{ animationDelay: `${delay}ms` }} />
        ))}
      </span>
      Thinking…
    </p>
  );
}

function Footer({ turn, selected, onSelect }: { turn: Turn; selected: boolean; onSelect: () => void }) {
  if (!turn.run) return null;
  const steps = turn.spans.filter((s) => !s.parent_id).length;
  const done = turn.status === "done";
  const summary = done ? resultSummary(turn.run.result) : null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-soft">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className="chip"
      >
        {selected ? "Showing" : "Show"} its {steps} step{steps === 1 ? "" : "s"}
      </button>
      {summary && <span>{summary}</span>}
      {done && turn.run.duration_ms !== null && <span>{formatDuration(turn.run.duration_ms)}</span>}
      {done && !turn.replay && (
        <Link href={`/runs/${turn.run.id}`} className="text-ink hover:underline">
          Open in the flow viewer
        </Link>
      )}
    </div>
  );
}

/** The conversation: each question, its answer as it is written, and a way to see how it was made. */
export function MessageList({ turns, selectedId, onSelect }: { turns: Turn[]; selectedId: string | null; onSelect: (id: string) => void }) {
  return (
    <ol className="space-y-7">
      {turns.map((turn) => (
        <li key={turn.id} className="space-y-3">
          <p className="ml-auto w-fit max-w-[85%] whitespace-pre-line rounded-md bg-tile px-4 py-2.5 text-sm">
            {turn.question}
          </p>
          <article aria-busy={turn.status === "waiting" || turn.status === "streaming"} className="max-w-[95%]">
            <p className="mb-2 flex items-center gap-2 text-xs font-medium text-soft">
              Glassbox
              {turn.replay && <span className="bg-now px-2 py-0.5 text-xs">Recorded answer</span>}
            </p>
            {turn.status === "waiting" && !turn.answer ? <Thinking /> : <AnswerText text={turn.answer} writing={turn.status === "streaming"} />}
            {turn.status === "error" && (
              <p role="alert" className="mt-2 text-sm text-look">
                {turn.error}
                {turn.run && !turn.replay && (
                  <>
                    {" "}
                    <Link href={`/runs/${turn.run.id}`} className="text-look underline-offset-2 hover:underline">
                      See what happened in the flow viewer
                    </Link>
                  </>
                )}
              </p>
            )}
            <Footer turn={turn} selected={turn.id === selectedId} onSelect={() => onSelect(turn.id)} />
          </article>
        </li>
      ))}
    </ol>
  );
}
