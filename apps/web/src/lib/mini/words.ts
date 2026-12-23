/** Plain questions about a sentence, answered by the model in `engine.ts`. */
import { type Chance, CONTEXT, END, type Engine, PIECES, type Reading } from "./engine";

/** A sentence the visitor put in keeps its last pieces, so there is room left to write. */
export const MOST_PIECES = 40;

export type Favourite = Chance & {
  /** The piece finished into a whole word, with the machine's own best next pieces. */
  word: string;
};

export type Sentence = { text: string; ids: number[]; reading: Reading; chances: number[]; favourites: Favourite[] };

export function readSentence(engine: Engine, text: string): Sentence {
  const ids = engine.encode(text.trim()).slice(-MOST_PIECES);
  const reading = engine.read(ids);
  const chances = engine.chances(reading.end);
  return { text, ids, reading, chances, favourites: favourites(engine, chances, ids) };
}

const startsWord = (text: string) => /^ [A-Za-z]/.test(text);

/** A piece can be the start of a longer word. Finish it with the machine's own best next pieces. */
export function finish(engine: Engine, id: number, before: readonly number[]): string {
  let word = engine.text(id);
  if (!startsWord(word)) return word;
  const line = [...before, id];
  for (let i = 0; i < 5 && line.length < CONTEXT; i++) {
    const [next] = engine.best(engine.chances(engine.read(line).end), 1);
    if (!/^[a-z]+$/.test(next.text)) break;
    word += next.text;
    line.push(next.id);
  }
  return word;
}

export const favourites = (engine: Engine, chances: readonly number[], before: readonly number[], n = 5): Favourite[] =>
  engine.best(chances, n).map((b) => ({ ...b, word: finish(engine, b.id, before) }));

/** The chance of a whole word coming next: the chance of its first piece, times the next, and so on. */
export function chanceOf(engine: Engine, word: string, before: readonly number[]): number {
  let p = 1;
  const line = [...before];
  for (const id of engine.encode(` ${word.trim()}`)) {
    if (line.length >= CONTEXT) break;
    p *= engine.chances(engine.read(line).end)[id];
    line.push(id);
  }
  return p;
}

/** How much the last piece took from each piece so far, averaged over all eight looks. */
export function looksBack(reading: Reading): number[] {
  const all = reading.looks.flat();
  return all[0].map((_, j) => all.reduce((sum, look) => sum + look[j], 0) / all.length);
}

/** 1 when two rows of numbers point the same way, 0 when they have nothing in common. */
export function likeness(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let x = 0;
  let y = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    x += a[i] ** 2;
    y += b[i] ** 2;
  }
  return dot / Math.sqrt(x * y);
}

export type Match = { id: number; likeness: number };

/** Whole words, from the most like this piece to the least. */
export function matches(engine: Engine, id: number): Match[] {
  const same = engine.text(id).trim().toLowerCase();
  const row = engine.row(id);
  const found: Match[] = [];
  for (let other = 0; other < PIECES; other++) {
    const text = engine.text(other);
    if (/^ [A-Za-z]{3,}$/.test(text) && text.trim().toLowerCase() !== same) found.push({ id: other, likeness: likeness(row, engine.row(other)) });
  }
  return found.sort((a, b) => b.likeness - a.likeness);
}

/** Multiplications for one new piece with `n` pieces in view: the same count the Python engine keeps. */
export function multiplications(n: number): number {
  const places = 64;
  const lookBack = 4 * 192 - 256 + 4 * 64 * 64 + 2 * n * 64;
  const workOut = 2 * 64 * 256;
  const scores = 192 + 64 * 1024 + 1024;
  return places + 2 * (lookBack + workOut) + scores;
}

/** Which piece a random number between 0 and 1 lands on, with the likeliest pieces laid out first. */
export function draw(chances: readonly number[], random: number): number {
  const order = chances.map((p, id) => ({ p, id })).sort((a, b) => b.p - a.p);
  let sum = 0;
  return (order.find(({ p }) => (sum += p) > random) ?? order[0]).id;
}

/** A piece as it is shown on a tile. */
export function shown(engine: Engine, id: number): string {
  if (id === END) return "The end";
  return engine.text(id).replace(/^ /, "").replace(/\n/g, "↵") || "␣";
}

/** Places grouped so that the pieces of one word stay together. */
export function groupWords(engine: Engine, ids: readonly number[]): number[][] {
  const words: number[][] = [];
  ids.forEach((id, i) => {
    const joins = i > 0 && /^[A-Za-z]/.test(engine.text(id)) && /[A-Za-z]$/.test(engine.text(ids[i - 1]));
    if (joins) words[words.length - 1].push(i);
    else words.push([i]);
  });
  return words;
}

/** A chance in words people use. It never rounds up to certain or down to never. */
export function sayPercent(p: number): string {
  if (p >= 0.995) return "over 99%";
  if (p >= 0.01) return `${Math.round(p * 100)}%`;
  return p >= 0.001 ? "under 1%" : "under 0.1%";
}
