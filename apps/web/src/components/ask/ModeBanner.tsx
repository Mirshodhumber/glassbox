import type { AssistantMode } from "@glassbox/api-client";

import { StatusDot } from "@/components/flow/StatusDot";
import { modelLabel } from "@/lib/ask";

type Props = { mode: AssistantMode; model: string | null; questionsPerHour: number; recordings: number };

/** Whether answers are being written now, and if not, what you can do instead. */
export function ModeBanner({ mode, model, questionsPerHour, recordings }: Props) {
  if (mode === "live") {
    return (
      <p className="flex items-start gap-2 text-xs leading-relaxed text-zinc-400">
        <StatusDot status="running" className="mt-1 size-2 shrink-0" />
        <span>
          <span className="text-sky-200">Live:</span> answers are written by {model ? modelLabel(model) : "Claude"} as you watch. Up to{" "}
          {questionsPerHour} questions an hour.
        </span>
      </p>
    );
  }
  const replayHint =
    recordings > 0
      ? "Replay a recorded answer below to see exactly how one was made: every step in it really ran."
      : "No answers have been recorded yet, so there is nothing to replay; the steps an answer takes are described beside this.";
  return (
    <p className="flex items-start gap-2 text-xs leading-relaxed text-zinc-400">
      <span aria-hidden className="mt-1 size-2 shrink-0 rounded-full bg-amber-300" />
      <span>
        {mode === "replay" ? (
          <>
            <span className="text-amber-200">Today&apos;s budget for live answers is spent.</span> Live answers return tomorrow (UTC).{" "}
          </>
        ) : (
          <>
            <span className="text-amber-200">Live answers are switched off on this server.</span>{" "}
          </>
        )}
        {replayHint}
      </span>
    </p>
  );
}
