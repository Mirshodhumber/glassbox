"use client";

import type { LmTokensStation, TokenizeResult } from "@glassbox/api-client";
import { type FormEvent, type ReactNode, useState } from "react";

import { TokenChips, showToken } from "@/components/lm/TokenChips";
import { useTokenize } from "@/hooks/useTokenize";

import { Panel, Stat } from "../Panel";
import { StationLayout } from "../StationLayout";

/** A stage's label. A long word lists only its bytes and its final tokens, so its last row says how many merges led there. */
export function stageLabel(stage: number, stages: number, merges: number): string {
  if (stage === 0) return "bytes";
  if (stage === stages - 1 && merges !== stages - 1) return `after ${merges} merges`;
  return `merge ${stage}`;
}

export function Merges({ result }: { result: TokenizeResult }) {
  return (
    <ol className="space-y-3">
      {result.words.map((word, w) => (
        <li key={w} className="rounded-xl bg-black/20 p-3 ring-1 ring-white/5">
          <p className="text-xs text-zinc-500">
            <span className="font-mono text-zinc-300">{showToken(word.text)}</span>: {word.stages[0].length} bytes →{" "}
            {word.stages.at(-1)!.length} {word.stages.at(-1)!.length === 1 ? "token" : "tokens"}
          </p>
          <ol className="mt-2 space-y-1.5">
            {word.stages.map((stage, s) => (
              <li key={s} className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-[10px] text-zinc-500">{stageLabel(s, word.stages.length, word.merges)}</span>
                <TokenChips tokens={stage} ids={false} tone={s === word.stages.length - 1 ? "violet" : "zinc"} label={`${word.text} after ${s} merges`} />
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}

export function LmTokensView({ data, narration }: { data: LmTokensStation; narration: ReactNode }) {
  const tokenize = useTokenize();
  const [text, setText] = useState(data.example.tokens.map((t) => t.text).join(""));
  const result = tokenize.data ?? data.example;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) tokenize.mutate(text);
  };

  const scene = (
    <figure className="space-y-4 rounded-2xl bg-zinc-900/60 p-5 ring-1 ring-white/10">
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="tokenize-text">
          Text to split into tokens
        </label>
        <input
          id="tokenize-text"
          value={text}
          maxLength={500}
          onChange={(e) => setText(e.target.value)}
          className="min-w-0 flex-1 rounded-lg bg-black/30 px-3 py-2 text-sm text-zinc-100 ring-1 ring-white/10 focus:outline-none focus:ring-violet-400/60"
        />
        <button type="submit" disabled={tokenize.isPending} className="rounded-lg bg-violet-500/80 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-60">
          {tokenize.isPending ? "Splitting…" : "Split into tokens"}
        </button>
      </form>
      {tokenize.error && (
        <p role="alert" className="text-xs text-rose-200">
          {tokenize.error.message}
        </p>
      )}
      <div>
        <p className="text-xs text-zinc-400">
          {result.characters} characters · {result.bytes} bytes · <span className="text-violet-200">{result.tokens.length} tokens</span>
        </p>
        <div className="mt-2">
          <TokenChips tokens={result.tokens} label="The text as tokens" />
          {result.tokens.some((t) => t.id < 256 && t.text.includes("\uFFFD")) && (
            <p className="mt-2 text-xs text-zinc-500">
              A token like 0xF0 is a single byte. The stories had no emoji or accented letters, so the tokenizer never learned them as pieces and spells them byte by byte: an emoji takes four.
            </p>
          )}
        </div>
      </div>
      <details className="group" open>
        <summary className="cursor-pointer text-xs text-zinc-400 hover:text-zinc-200">How each word was merged</summary>
        <div className="mt-3 max-h-96 overflow-y-auto pr-1">
          <Merges result={result} />
        </div>
      </details>
    </figure>
  );

  return (
    <StationLayout scene={scene} narration={narration}>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Vocabulary" value={data.vocab_size.toLocaleString("en-US")} hint="tokens it knows" />
        <Stat label="Single bytes" value="256" hint="so any text works" />
        <Stat label="Learned merges" value={String(data.merges)} />
        <Stat label="Bytes per token" value={data.bytes_per_token.toFixed(2)} hint="on the stories" />
      </dl>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="The first merges it learned" note="The most frequent pair of neighbours becomes one new token, again and again.">
          <ol className="grid gap-1.5 text-sm sm:grid-cols-2">
            {data.first_merges.map((m) => (
              <li key={m.rank} className="flex items-center gap-1.5 font-mono">
                <span className="w-6 text-right text-[10px] tabular-nums text-zinc-500">{m.rank + 1}</span>
                <span className="text-zinc-400">{showToken(m.left.text)}</span>+<span className="text-zinc-400">{showToken(m.right.text)}</span>→
                <span className="text-violet-100">{showToken(m.merged.text)}</span>
              </li>
            ))}
          </ol>
        </Panel>
        <Panel title="The longest tokens" note="Whole words the stories use so often that each became a single token.">
          <TokenChips tokens={data.longest} label="Longest tokens" />
        </Panel>
      </div>
    </StationLayout>
  );
}
