"use client";

import type { LmStoriesStation } from "@glassbox/api-client";
import { type ReactNode, useState } from "react";

import { showToken } from "@/components/lm/TokenChips";

import { Panel, Stat } from "../Panel";
import { StationLayout } from "../StationLayout";

const count = (n: number) => n.toLocaleString("en-US");

export function LmStoriesView({ data, narration }: { data: LmStoriesStation; narration: ReactNode }) {
  const [index, setIndex] = useState(0);
  const max = Math.max(...data.common_tokens.map((t) => t.count), 1);

  const scene = (
    <figure className="rounded-2xl bg-zinc-900/60 p-5 ring-1 ring-white/10">
      <div className="flex items-center justify-between gap-3">
        <figcaption className="text-sm font-medium text-zinc-200">
          A story from the training set <span className="text-zinc-500">({index + 1} of {data.examples.length})</span>
        </figcaption>
        <div className="flex gap-1.5">
          {data.examples.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIndex(i)}
              aria-pressed={i === index}
              aria-label={`Story ${i + 1}`}
              className="grid size-7 place-items-center rounded-full text-xs text-zinc-300 ring-1 ring-white/10 hover:bg-white/5 aria-pressed:bg-violet-500/20 aria-pressed:text-violet-100 aria-pressed:ring-violet-400/40"
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>
      <blockquote className="mt-4 whitespace-pre-line rounded-xl bg-black/20 p-4 text-[15px] leading-relaxed text-zinc-200 ring-1 ring-white/5">
        {data.examples[index]}
      </blockquote>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Stories" value={count(data.stories)} />
        <Stat label="Held out" value={count(data.validation_stories)} hint="never trained on" />
        <Stat label="Characters" value={`${(data.characters / 1e6).toFixed(1)}M`} />
        <Stat label="Tokens" value={`${(data.tokens / 1e6).toFixed(2)}M`} />
      </dl>
    </figure>
  );

  return (
    <StationLayout scene={scene} narration={narration}>
      <Panel title="The 30 most common tokens" note="How often each appears in the training stories. A dot is a space: ·the is one token, a space and the word.">
        <ol className="grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
          {data.common_tokens.map(({ token, count: n }) => (
            <li key={token.id} className="grid grid-cols-[5rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-xs">
              <span className="truncate font-mono text-sm text-violet-100">{showToken(token.text)}</span>
              <span className="h-2 rounded-full bg-violet-400/60" style={{ width: `${(n / max) * 100}%` }} aria-hidden />
              <span className="text-right tabular-nums text-zinc-400">{count(n)}</span>
            </li>
          ))}
        </ol>
      </Panel>
    </StationLayout>
  );
}
