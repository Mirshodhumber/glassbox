"use client";

import type { AssistantStatus, ShowcaseItem } from "@glassbox/api-client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { TraceExplorer } from "@/components/flow/TraceExplorer";
import { useAsk } from "@/hooks/useAsk";
import { api } from "@/lib/api";
import { answerAt, historyFor, type Turn } from "@/lib/ask";

import { AskBox } from "./AskBox";
import { HowItWorks } from "./HowItWorks";
import { MessageList } from "./MessageList";
import { ModeBanner } from "./ModeBanner";

const STATUS_KEY = ["assistant"];

async function fetchStatus(): Promise<AssistantStatus> {
  const { data, error } = await api.GET("/api/v1/assistant");
  if (!data) throw new Error(error ? "The API answered with an error." : "Couldn't reach the API.");
  return data;
}

function Chip({ children, onClick, disabled = false }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-xl px-3 py-2 text-left text-xs leading-snug text-zinc-300 ring-1 ring-white/10 transition hover:bg-white/5 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/** Chat on one side, the live trace of the answer being made on the other. */
export function AskView() {
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: STATUS_KEY, queryFn: fetchStatus, refetchOnWindowFocus: false });
  const refreshStatus = useCallback(() => void queryClient.invalidateQueries({ queryKey: STATUS_KEY }), [queryClient]);
  const { turns, ask, replay } = useAsk(refreshStatus);

  const maxChars = status.data?.max_question_chars ?? 500;
  const [input, setInput] = useState(() => (params.get("q") ?? "").slice(0, 500));
  // null: follow the newest answer. An id: the answer whose steps were picked.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // How far into its replay a recorded answer is, so its text keeps pace with its trace.
  const [clock, setClock] = useState<{ id: string; ms: number } | null>(null);
  const [played, setPlayed] = useState<ReadonlySet<string>>(() => new Set());
  const scroller = useRef<HTMLDivElement>(null);
  const behind = useRef<HTMLElement>(null);

  const mode = status.data?.mode;
  const live = mode === "live";
  const busy = turns.some((t) => !t.replay && (t.status === "waiting" || t.status === "streaming"));
  const shown = turns.find((t) => t.id === selectedId) ?? turns.at(-1) ?? null;

  const textOf = (turn: Turn): string => {
    if (!turn.replay || !turn.run || turn.id !== shown?.id) return turn.answer;
    if (clock?.id === turn.id) return answerAt({ run: turn.run, spans: turn.spans }, clock.ms);
    return played.has(turn.id) ? turn.answer : "";
  };
  const displayed = turns.map((t) => {
    const answer = textOf(t);
    return answer === t.answer ? t : { ...t, answer, status: answer.length < t.answer.length ? ("streaming" as const) : t.status };
  });

  // The trace explorer keeps this in a ref, so a new function each render is fine.
  const onElapsed = (ms: number) => {
    if (!shown?.replay) return;
    const id = shown.id;
    setClock({ id, ms });
    setPlayed((set) => (set.has(id) ? set : new Set(set).add(id)));
  };

  // Keep the newest words in view while they are written, unless the reader has scrolled up.
  const lastLength = displayed.reduce((n, t) => n + t.answer.length, 0) + displayed.length;
  useEffect(() => {
    const el = scroller.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 120) el.scrollTop = el.scrollHeight;
  }, [lastLength]);

  const submit = (question: string) => {
    const q = question.trim();
    if (!q || busy || !live) return;
    setSelectedId(null);
    setInput("");
    void ask(q, historyFor(turns));
  };
  // On narrow screens the steps sit below the chat: bring them into view when picked.
  const showSteps = (id: string) => {
    setSelectedId(id);
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => behind.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" }), 0);
    }
  };
  const playRecording = (item: ShowcaseItem) => {
    setSelectedId(null);
    void replay(item.slug, item.question);
  };

  const showcase = status.data?.showcase ?? [];
  const suggestions = status.data?.suggestions ?? [];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section aria-label="Conversation" className="flex flex-col rounded-2xl bg-zinc-900/60 ring-1 ring-white/10 lg:sticky lg:top-20 lg:h-[calc(100dvh-7rem)] lg:max-h-[46rem]">
        <div className="border-b border-white/5 px-5 py-4">
          {status.data ? (
            <ModeBanner mode={status.data.mode} model={status.data.model} questionsPerHour={status.data.questions_per_hour} recordings={showcase.length} />
          ) : status.isError ? (
            <p role="alert" className="text-xs text-rose-200">
              Couldn&apos;t reach the API, so the assistant can&apos;t answer right now.{" "}
              <button type="button" onClick={() => void status.refetch()} className="underline underline-offset-2">
                Try again
              </button>
            </p>
          ) : (
            <div aria-busy="true" aria-label="Checking the assistant" className="h-4 w-3/4 animate-pulse rounded bg-white/5" />
          )}
        </div>

        <div ref={scroller} className="min-h-[16rem] flex-1 overflow-y-auto px-5 py-5">
          {turns.length ? (
            <MessageList turns={displayed} selectedId={shown?.id ?? null} onSelect={showSteps} />
          ) : (
            <div>
              <p className="text-sm leading-relaxed text-zinc-400">
                Ask about the house-prices journey: why the model predicts what it does, what a step is for, or what a neighbourhood would
                cost. The assistant looks things up in Glassbox and runs the real model to answer.
              </p>
              {live && suggestions.length > 0 && (
                <>
                  <p className="mt-6 text-xs font-medium uppercase tracking-wider text-zinc-500">Try one</p>
                  <div className="mt-3 flex flex-col gap-2">
                    {suggestions.map((q) => (
                      <Chip key={q} onClick={() => submit(q)} disabled={busy}>
                        {q}
                      </Chip>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-white/5 px-5 py-4">
          {live || !status.data ? (
            <AskBox value={input} onChange={setInput} onSubmit={() => submit(input)} maxLength={maxChars} disabled={!live} busy={busy} />
          ) : showcase.length > 0 ? (
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">Replay a recorded answer</p>
              <div className="mt-3 flex flex-col gap-2">
                {showcase.map((item) => (
                  <Chip key={item.slug} onClick={() => playRecording(item)}>
                    {item.question}
                  </Chip>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-zinc-500">Nothing to ask or replay right now. The journey and the runs still work.</p>
          )}
        </div>
      </section>

      <section ref={behind} aria-labelledby="behind-heading" className="min-w-0 scroll-mt-20">
        <h2 id="behind-heading" className="text-sm font-medium text-zinc-300">
          Behind the scenes
        </h2>
        <p className="mt-1 text-xs text-zinc-500">
          {shown ? `How the answer to “${shown.question.slice(0, 80)}${shown.question.length > 80 ? "…" : ""}” was made.` : "What happens when you ask."}
        </p>
        <div className="mt-4">
          {shown?.run ? (
            <TraceExplorer
              key={shown.id}
              run={shown.run}
              spans={shown.spans}
              live={!shown.replay && (shown.status === "waiting" || shown.status === "streaming")}
              autoPlay={shown.replay && !played.has(shown.id)}
              onElapsedChange={onElapsed}
            />
          ) : shown && shown.status !== "error" ? (
            <div aria-busy="true" aria-label="Starting" className="h-80 animate-pulse rounded-2xl bg-white/[0.03] ring-1 ring-white/5" />
          ) : (
            <HowItWorks />
          )}
        </div>
      </section>
    </div>
  );
}
