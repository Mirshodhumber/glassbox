"use client";

import type { EngineRun, TokenPiece } from "@glassbox/api-client";
import katex from "katex";
import { useMemo } from "react";

import { showToken } from "../TokenChips";
import { PARTS, isStream, kindOf } from "./parts";
import { VectorStrip, vectorStats } from "./VectorStrip";

function Formula({ tex }: { tex: string }) {
  const html = useMemo(() => katex.renderToString(tex, { throwOnError: false, displayMode: true }), [tex]);
  // The formulas are this file's own constants, rendered by KaTeX: no visitor input reaches this HTML.
  return <div className="overflow-x-auto text-ink" dangerouslySetInnerHTML={{ __html: html }} />;
}

const largest = (...rows: (number[] | null | undefined)[]) => Math.max(...rows.flatMap((r) => (r ?? []).map(Math.abs)), 1e-9);

function Strip({ label, values, previous, scale }: { label: string; values: number[]; previous?: number[] | null; scale?: number }) {
  const { min, max, mean } = vectorStats(values);
  return (
    <div>
      <p className="mb-1 flex flex-wrap justify-between gap-x-3 text-xs text-soft">
        <span>{label}</span>
        <span className="tabular-nums text-soft">
          min {min.toFixed(2)} · mean {mean.toFixed(2)} · max {max.toFixed(2)}
        </span>
      </p>
      <VectorStrip values={values} previous={previous} label={label} scale={scale} />
    </div>
  );
}

function Heads({ heads, tokens }: { heads: number[][]; tokens: TokenPiece[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-0.5 text-xs" aria-label="How much each head read each token">
        <thead>
          <tr>
            <th />
            {tokens.map((t, i) => (
              <th key={i} scope="col" className="whitespace-pre px-0.5 font-mono font-normal text-ink">
                {showToken(t.text, t.id)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {heads.map((row, h) => (
            <tr key={h}>
              <th scope="row" className="whitespace-nowrap pr-2 text-left font-normal text-soft">
                Head {h + 1}
              </th>
              {row.map((w, i) => (
                <td key={i}>
                  <span
                    className="block h-6 min-w-9 text-center leading-6 tabular-nums text-tile-ink"
                    style={{ backgroundColor: `color-mix(in oklab, var(--color-look-fill) ${Math.round(4 + 56 * w)}%, var(--color-tile))` }}
                    title={`${showToken(tokens[i]?.text ?? "", tokens[i]?.id)}: ${(w * 100).toFixed(1)}%`}
                  >
                    {w >= 0.1 ? Math.round(w * 100) : ""}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Bars({ rows }: { rows: { label: string; value: number; text: string; picked?: boolean }[] }) {
  const lo = Math.min(...rows.map((r) => r.value));
  const hi = Math.max(...rows.map((r) => r.value));
  return (
    <ol className="space-y-1">
      {rows.map((r, i) => (
        <li key={i} className="grid grid-cols-[6rem_minmax(0,1fr)_4rem] items-center gap-2 text-xs">
          <span className={`truncate whitespace-pre font-mono text-ink`}>{r.label}</span>
          <span
            className={`h-2.5 ${r.picked ? "bg-now" : "bg-edge"}`}
            style={{ width: `${hi === lo ? 100 : 8 + (92 * (r.value - lo)) / (hi - lo)}%` }}
            aria-hidden
          />
          <span className="text-right tabular-nums text-soft">{r.text}</span>
        </li>
      ))}
    </ol>
  );
}

/** A token inside a sentence, boxed so a token like "," doesn't read as punctuation. */
function Chip({ text, id }: { text: string; id: number }) {
  return <span className="whitespace-pre rounded bg-now px-1.5 py-0.5 font-serif">{showToken(text, id)}</span>;
}

const pct = (p: number) => (p >= 0.995 ? ">99%" : p < 0.001 ? "<0.1%" : `${(p * 100).toFixed(1)}%`);

type Props = { run: EngineRun; step: number; part: number };

/** Everything one part did for one token: what it is for, its formula, and its numbers in and out. */
export function PartDetail({ run, step: stepIndex, part: partIndex }: Props) {
  const step = run.steps[stepIndex];
  const part = step.parts[partIndex];
  const kind = kindOf(part.key);
  const info = PARTS[kind];
  const before = step.parts
    .slice(0, partIndex)
    .reverse()
    .find((p) => isStream(p.key))?.vector;
  const input = step.parts[partIndex - 1]?.vector;
  const tokens: TokenPiece[] = [...run.prompt, ...run.steps.map((s) => ({ id: s.picked.id, text: s.picked.text }))].slice(0, step.position + 1);

  let body: React.ReactNode = null;
  if (kind === "embed" && part.token_row && part.position_row && part.vector) {
    const scale = largest(part.token_row, part.position_row, part.vector);
    body = (
      <>
        <Strip label={`Token row for ${showToken(step.token_in.text, step.token_in.id)} (id ${step.token_in.id})`} values={part.token_row} scale={scale} />
        <Strip label={`Position row for place ${step.position + 1} in the text`} values={part.position_row} scale={scale} />
        <Strip label="Their sum: the stream this token carries" values={part.vector} scale={scale} />
      </>
    );
  } else if (kind === "norm" && part.vector) {
    body = (
      <>
        {before && <Strip label="In: the stream" values={before} />}
        <Strip label="Out: normalised" values={part.vector} />
      </>
    );
  } else if (kind === "attention" && part.vector) {
    body = (
      <>
        <p className="text-xs text-soft">How much each head read each token so far, in percent. Each row adds up to 100; shares under 10 are left blank (hover a cell for its exact share).</p>
        {part.heads && <Heads heads={part.heads} tokens={tokens} />}
        <Strip label="Out: what attention adds to the stream" values={part.vector} />
      </>
    );
  } else if ((kind === "add_attention" || kind === "add_feed_forward") && part.vector) {
    const scale = largest(before, part.vector);
    body = (
      <>
        {before && <Strip label="The stream before" values={before} scale={scale} />}
        {input && <Strip label="The update" values={input} scale={scale} />}
        <Strip label="The stream after (outlined: changed most)" values={part.vector} previous={before} scale={scale} />
      </>
    );
  } else if (kind === "feed_forward" && part.vector && part.neurons) {
    const neurons = part.neurons;
    const scale = largest(neurons);
    const strongest = neurons
      .map((v, i) => ({ v, i }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 12);
    body = (
      <>
        {input && <Strip label="In: normalised" values={input} />}
        <div>
          <p className="mb-1 text-xs text-soft">The {neurons.length} neurons after GELU (64 per row)</p>
          <div className="space-y-px">
            {Array.from({ length: Math.ceil(neurons.length / 64) }, (_, r) => (
              <VectorStrip key={r} values={neurons.slice(r * 64, r * 64 + 64)} scale={scale} label={`Neurons ${r * 64 + 1} to ${r * 64 + 64}`} />
            ))}
          </div>
          <p className="mt-2 text-xs text-soft">
            Strongest:{" "}
            {strongest.map(({ v, i }) => (
              <span key={i} className="mr-2 tabular-nums text-ink">
                #{i + 1} {v.toFixed(2)}
              </span>
            ))}
          </p>
        </div>
        <Strip label="Out: what the feed-forward adds" values={part.vector} />
      </>
    );
  } else if (kind === "scores") {
    body = (
      <>
        <p className="text-xs text-soft">1,024 scores, one per token. The 10 highest:</p>
        <Bars rows={step.top.map((c) => ({ label: showToken(c.text, c.id), value: c.score, text: c.score.toFixed(2) }))} />
      </>
    );
  } else if (kind === "pick") {
    const shown = step.top.reduce((sum, c) => sum + c.probability, 0);
    body = (
      <>
        <Bars rows={step.top.map((c) => ({ label: showToken(c.text, c.id), value: c.probability, text: pct(c.probability), picked: c.id === step.picked.id }))} />
        <div>
          <p className="mb-1 text-xs text-soft">All probabilities laid end to end{step.draw !== null ? ", and where the random number landed" : ""}:</p>
          <div className="relative flex h-6 overflow-hidden rounded-md ring-2 ring-edge" aria-hidden>
            {step.top.map((c) => (
              <span
                key={c.id}
                className={`h-full border-r border-tile ${c.id === step.picked.id ? "bg-now" : "bg-edge"}`}
                style={{ width: `${c.probability * 100}%` }}
                title={`${showToken(c.text, c.id)} ${pct(c.probability)}`}
              />
            ))}
            <span className="h-full flex-1 bg-ground" title={`the other 1,014 tokens: ${pct(Math.max(0, 1 - shown))}`} />
            {step.draw !== null && <span className="absolute inset-y-0 w-1 bg-look-fill" style={{ left: `${step.draw * 100}%` }} />}
          </div>
          <p className="mt-2 text-xs text-ink">
            {step.draw === null ? (
              <>
                Temperature 0: no random draw. It takes the top token, <Chip text={step.picked.text} id={step.picked.id} />, every time.
              </>
            ) : (
              <>
                Temperature {run.temperature}: the random number {step.draw.toFixed(3)} landed on{" "}
                <Chip text={step.picked.text} id={step.picked.id} />, which had a {pct(step.picked.probability)} chance.
              </>
            )}
          </p>
        </div>
      </>
    );
  }

  return (
    <section aria-live="polite" className="space-y-4 bg-pane p-5">
      <header>
        <p className="text-xs text-ink">
          Writing token {stepIndex + 1} of {run.steps.length} · part {partIndex + 1} of {step.parts.length}
        </p>
        <h3 className="mt-1 text-lg">{part.title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-soft">{info.plain}</p>
      </header>
      <Formula tex={info.formula} />
      <div className="space-y-3">{body}</div>
    </section>
  );
}
