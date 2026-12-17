import Link from "next/link";

import type { Turn } from "@/lib/ask";
import { resultSummary } from "@/lib/flow";
import { formatDuration } from "@/lib/format";

import { AnswerText } from "./AnswerText";

function Thinking() {
  return (
    <p className="flex items-center gap-2 text-sm text-zinc-400">
      <span aria-hidden className="flex gap-1">
        {[0, 150, 300].map((delay) => (
          <span key={delay} className="size-1.5 animate-bounce rounded-full bg-violet-300" style={{ animationDelay: `${delay}ms` }} />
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
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-zinc-500">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={`rounded-lg px-2.5 py-1 ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
          selected ? "bg-violet-500/15 text-violet-100 ring-violet-400/40" : "text-zinc-300 ring-white/10 hover:bg-white/5"
        }`}
      >
        {selected ? "Showing" : "Show"} its {steps} step{steps === 1 ? "" : "s"}
      </button>
      {summary && <span>{summary}</span>}
      {done && turn.run.duration_ms !== null && <span>{formatDuration(turn.run.duration_ms)}</span>}
      {done && !turn.replay && (
        <Link href={`/runs/${turn.run.id}`} className="text-violet-300 hover:underline">
          Open in the flow viewer →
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
          <p className="ml-auto w-fit max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-sm bg-violet-500/15 px-4 py-2.5 text-sm text-violet-50 ring-1 ring-violet-400/20">
            {turn.question}
          </p>
          <article aria-busy={turn.status === "waiting" || turn.status === "streaming"} className="max-w-[95%]">
            <p className="mb-2 flex items-center gap-2 text-xs font-medium text-zinc-500">
              <span aria-hidden className="size-3.5 rounded bg-gradient-to-br from-violet-400 to-cyan-300" />
              Glassbox
              {turn.replay && <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-200 ring-1 ring-amber-400/30">Recorded answer</span>}
            </p>
            {turn.status === "waiting" && !turn.answer ? <Thinking /> : <AnswerText text={turn.answer} writing={turn.status === "streaming"} />}
            {turn.status === "error" && (
              <p role="alert" className="mt-2 text-sm text-rose-200">
                {turn.error}
                {turn.run && !turn.replay && (
                  <>
                    {" "}
                    <Link href={`/runs/${turn.run.id}`} className="text-rose-100 underline-offset-2 hover:underline">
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
