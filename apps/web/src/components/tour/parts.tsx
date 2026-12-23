import type { ReactNode } from "react";

import type { Engine } from "@/lib/mini/engine";
import { type Favourite, groupWords, sayPercent, shown } from "@/lib/mini/words";
import { sourceUrl } from "@/lib/site";

type TilesProps = {
  engine: Engine;
  ids: readonly number[];
  /** What stands at the end, where the next word goes. */
  slot?: string;
  className?: string;
  mark?: (place: number) => string;
  under?: (place: number) => ReactNode;
  /** Makes every tile a button. `label` says what tapping does, for screen readers. */
  onTap?: (place: number) => void;
  label?: string;
};

/** The sentence in the machine: one tile per piece, with the pieces of a word joined up. */
export function Tiles({ engine, ids, slot = "?", className = "", mark, under, onTap, label = "" }: TilesProps) {
  return (
    <div className={`tiles ${className}`}>
      {groupWords(engine, ids).map((places) => (
        <span key={places[0]} className="w">
          {places.map((i) => {
            const text = shown(engine, ids[i]);
            const style = `word ${mark?.(i) ?? ""}`;
            return (
              <span key={i} data-place={i}>
                {onTap ? (
                  <button type="button" className={style} aria-label={`${label} ${text}`} onClick={() => onTap(i)}>
                    {text}
                  </button>
                ) : (
                  <span className={style}>{text}</span>
                )}
                {under?.(i)}
              </span>
            );
          })}
        </span>
      ))}
      <Slot>{slot}</Slot>
    </div>
  );
}

/** The same row before the machine has loaded: plain words, in the same places. */
export function PlainTiles({ text }: { text: string }) {
  return (
    <div className="tiles">
      {(text.match(/[A-Za-z]+|[^\sA-Za-z]+/g) ?? []).map((word, i) => (
        <span key={i} className="w">
          <span>
            <span className="word">{word}</span>
          </span>
        </span>
      ))}
      <Slot>?</Slot>
    </div>
  );
}

const Slot = ({ children }: { children: ReactNode }) => (
  <span className="w">
    <span className="word slot">{children}</span>
  </span>
);

/** A favourite, with the letters it would finish the word with in grey. */
export function FavouriteWord({ item }: { item: Favourite }) {
  if (/^\s*$/.test(item.text)) return <>{item.word.trim() || "new line"}</>;
  return (
    <>
      {item.text.trim()}
      {item.word.length > item.text.length && <span className="fin">{item.word.slice(item.text.length)}</span>}
    </>
  );
}

export const greyNote = (list: readonly Favourite[]): string =>
  list.some((f) => f.word.length > f.text.length) ? " Grey letters show how it would finish the word." : "";

type BarsProps = {
  items: readonly Favourite[];
  /** Every piece's chance before something changed, drawn as a line. */
  before?: readonly number[];
  picked?: number | null;
  onPick?: (id: number) => void;
};

/** Words and their chances. */
export function Bars({ items, before, picked, onPick }: BarsProps) {
  return (
    <div className="bars">
      {items.map((item) => (
        <div key={item.id} className="bar">
          {onPick ? (
            <button type="button" className="word" onClick={() => onPick(item.id)}>
              <FavouriteWord item={item} />
            </button>
          ) : (
            <span className="word">
              <FavouriteWord item={item} />
            </span>
          )}
          <span className="track" aria-hidden>
            <i className={item.id === picked ? "pick" : ""} style={{ width: `${item.p * 100}%` }} />
            {before && <u style={{ left: `${before[item.id] * 100}%` }} />}
          </span>
          <span className="amount">{sayPercent(item.p)}</span>
        </div>
      ))}
    </div>
  );
}

/** 64 numbers as light and dark stripes, in a given order so that rows can be compared. */
export function Stripes({ values, order }: { values: Float32Array; order: readonly number[] }) {
  const spread = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0) / values.length);
  return (
    <div className="stripes" role="img" aria-label="64 numbers drawn as light and dark stripes">
      {order.map((i) => {
        const dark = Math.round(50 + 25 * Math.max(-2, Math.min(2, values[i] / spread)));
        return <i key={i} style={{ background: `color-mix(in oklab, #0d2f28 ${dark}%, #ffffff)` }} />;
      })}
    </div>
  );
}

export function NumberTable({ head, rows }: { head: readonly string[]; rows: readonly (readonly (string | number)[])[] }) {
  return (
    <table>
      <thead>
        <tr>
          {head.map((h, i) => (
            <th key={i} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>{row.map((cell, j) => (j === 0 ? <th key={j} scope="row">{cell}</th> : <td key={j}>{cell}</td>))}</tr>
        ))}
      </tbody>
    </table>
  );
}

const PYTHON = "apps/api/src/glassbox_api/journeys/language_model";

/** The code behind a step: the Python that trained the model, or the copy that runs on this page. */
export function CodeLink({ file, children }: { file: string; children: ReactNode }) {
  return (
    <p>
      <a href={sourceUrl(file.includes("/") ? file : `${PYTHON}/${file}`)}>{children}</a>
    </p>
  );
}
