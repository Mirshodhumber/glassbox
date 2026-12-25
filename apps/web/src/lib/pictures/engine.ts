/**
 * The picture machine, running in the browser: the same network and the same two recipes as
 * `glassbox_api/journeys/pictures`, in plain TypeScript. `engine.test.ts` holds it to the Python
 * model's own drawings.
 *
 * A picture is 784 numbers, one per pixel, from -1 (paper) to 1 (ink). Drawing starts from static
 * and stops a number of times; at each stop the network is asked about the picture so far.
 */

import { Static } from "./random";

export type Recipe = "2020" | "2024";

/** The ten words it knows, in the order it learned them; index 10 means "no words". */
export const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"] as const;
export const NO_WORD = 10;
export const SIDE = 28;
export const PIXELS = SIDE * SIDE;
/** 2020: how many small steps of noise a picture goes through, and how big each one is. */
export const STEPS_2020 = 1000;

export type Checkpoint = { round: number; loss: number; drawings: string };

/** What `export_browser_model.py` writes to `/model/picture-<recipe>.json`. */
export type PictureFile = {
  recipe: Recipe;
  weights: number;
  config: { side: number; width: number; blocks: number; clock: number; words: number };
  tensors: Record<string, { shape: number[]; at: number }>;
  float16: string;
  /** Saved while it trained: the loss on test digits, and one drawing per word from the same static. */
  learning: Checkpoint[];
  /** One real training digit per word, as ink levels 0 to 255. */
  examples: string;
  /** Out of 100 drawings per number of stops, how many came out: read as the right digit, with no more ink than real handwriting. */
  readable: { push: number; stops: number[]; right: number[]; mostInk: number };
};

/** One stop on the way: the time on the clock, the picture so far, and the finished picture it expects. */
export type Moment = { time: number; picture: Float64Array; guess: Float64Array };

function halfToNumber(h: number): number {
  const sign = h & 0x8000 ? -1 : 1;
  const exponent = (h >> 10) & 31;
  const fraction = h & 1023;
  if (exponent === 0) return sign * fraction * 2 ** -24;
  return sign * (1 + fraction / 1024) * 2 ** (exponent - 15);
}

function unpack(base64: string): Float32Array {
  const raw = atob(base64);
  const out = new Float32Array(raw.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = halfToNumber(raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8));
  return out;
}

/** Ink levels, 0 to 255, from base64. */
export function inkFrom(base64: string): Uint8Array {
  const raw = atob(base64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** -1 to 1 becomes 0 to 255. */
export function toInk(picture: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(picture.length);
  for (let i = 0; i < picture.length; i++) out[i] = Math.round((Math.max(-1, Math.min(1, picture[i])) + 1) * 127.5);
  return out;
}

export function fromInk(ink: ArrayLike<number>): Float64Array {
  return Float64Array.from(ink, (v) => v / 127.5 - 1);
}

/** 2020: after step k, how much of the picture's strength is left (squared). */
const KEPT = (() => {
  const out = new Float64Array(STEPS_2020);
  let kept = 1;
  for (let k = 0; k < STEPS_2020; k++) {
    kept *= 1 - (1e-4 + ((0.02 - 1e-4) * k) / (STEPS_2020 - 1));
    out[k] = kept;
  }
  return out;
})();

const keptAt = (time: number) => KEPT[Math.round(time * STEPS_2020) - 1];

const clip = (v: number) => Math.max(-1, Math.min(1, v));

/** The times it stops at, from all static (1) down towards none. */
export function timeline(recipe: Recipe, stops: number): number[] {
  if (recipe === "2024") return Array.from({ length: stops }, (_, i) => 1 - i / stops);
  const ks: number[] = [];
  for (let i = 0; i < stops; i++) {
    const spot = stops === 1 || i === stops - 1 ? (i === 0 ? STEPS_2020 : 1) : STEPS_2020 + i * ((1 - STEPS_2020) / (stops - 1));
    const k = Math.floor(spot + 0.5);
    if (!ks.includes(k)) ks.push(k);
  }
  return ks.map((k) => k / STEPS_2020);
}

export class Painter {
  readonly recipe: Recipe;
  readonly weights: number;
  readonly width: number;
  readonly learning: Checkpoint[];
  readonly examples: Uint8Array[];
  readonly readable: PictureFile["readable"];
  /** How many times the network has been asked since the page opened. */
  calls = 0;
  private readonly t: Record<string, Float32Array>;
  private readonly blocks: number;
  private readonly clockSize: number;

  constructor(file: PictureFile) {
    this.recipe = file.recipe;
    this.weights = file.weights;
    this.width = file.config.width;
    this.blocks = file.config.blocks;
    this.clockSize = file.config.clock;
    this.learning = file.learning;
    this.readable = file.readable;
    const all = inkFrom(file.examples);
    this.examples = Array.from({ length: 10 }, (_, w) => all.slice(w * PIXELS, (w + 1) * PIXELS));
    const numbers = unpack(file.float16);
    this.t = Object.fromEntries(
      Object.entries(file.tensors).map(([name, { shape, at }]) => [name, numbers.subarray(at, at + shape.reduce((a, b) => a * b, 1))]),
    );
  }

  /** A word's own row of numbers: what the network adds to everything it sees when told that word. */
  wordRow(word: number): Float32Array {
    return this.t.words.subarray(word * this.width, (word + 1) * this.width);
  }

  /** The time as waves of different speeds, so the network can tell times apart. */
  clock(time: number): Float64Array {
    const half = this.clockSize / 2;
    const out = new Float64Array(this.clockSize);
    for (let k = 0; k < half; k++) {
      const angle = 1000 * time * Math.exp((-Math.log(10000) * k) / half);
      out[k] = Math.sin(angle);
      out[half + k] = Math.cos(angle);
    }
    return out;
  }

  /** The network's 784 answers for one picture, a time and a word. */
  answer(x: ArrayLike<number>, time: number, word: number): Float64Array {
    this.calls++;
    const w = this.width;
    const waves = this.clock(time);
    const clue = new Float64Array(w);
    const row = this.wordRow(word);
    for (let j = 0; j < w; j++) clue[j] = row[j];
    addTimes(clue, waves, this.t.clock, w);
    const first = Float64Array.from(this.t.in_bias);
    addTimes(first, x, this.t.pixels_in, w);
    let h = new Float64Array(w);
    for (let j = 0; j < w; j++) h[j] = silu(first[j] + clue[j]);
    for (let b = 0; b < this.blocks; b++) {
      const up = Float64Array.from(this.t[`block${b}.up_bias`]);
      addTimes(up, h, this.t[`block${b}.up`], w);
      for (let j = 0; j < w; j++) up[j] = silu(up[j] + clue[j]);
      const next = Float64Array.from(this.t[`block${b}.down_bias`]);
      addTimes(next, up, this.t[`block${b}.down`], w);
      for (let j = 0; j < w; j++) next[j] += h[j];
      h = next;
    }
    const out = Float64Array.from(this.t.out_bias);
    addTimes(out, h, this.t.pixels_out, PIXELS);
    const through = new Float64Array(PIXELS);
    addTimes(through, waves, this.t.pass_through, PIXELS);
    for (let i = 0; i < PIXELS; i++) out[i] += x[i] * through[i];
    return out;
  }

  /** The answer for `word`, pushed `push` times as far as the word moves it away from no words. */
  guided(x: ArrayLike<number>, time: number, word: number, push: number): Float64Array {
    if (word === NO_WORD || push === 0) return this.answer(x, time, NO_WORD);
    if (push === 1) return this.answer(x, time, word);
    const plain = this.answer(x, time, NO_WORD);
    const told = this.answer(x, time, word);
    return plain.map((p, i) => p + push * (told[i] - p));
  }

  /** The finished picture the machine expects, from its answer at this time. */
  guessFrom(x: ArrayLike<number>, time: number, answer: ArrayLike<number>): Float64Array {
    const out = new Float64Array(PIXELS);
    if (this.recipe === "2020") {
      const kept = keptAt(time);
      for (let i = 0; i < PIXELS; i++) out[i] = clip((x[i] - Math.sqrt(1 - kept) * answer[i]) / Math.sqrt(kept));
    } else {
      for (let i = 0; i < PIXELS; i++) out[i] = clip(x[i] - time * answer[i]);
    }
    return out;
  }

  /** A clean picture spoiled to `time` with `noise`, the way it was spoiled in training. */
  spoil(clean: ArrayLike<number>, noise: ArrayLike<number>, time: number): Float64Array {
    const out = new Float64Array(PIXELS);
    if (this.recipe === "2020") {
      const kept = keptAt(Math.max(1 / STEPS_2020, time));
      for (let i = 0; i < PIXELS; i++) out[i] = Math.sqrt(kept) * clean[i] + Math.sqrt(1 - kept) * noise[i];
    } else {
      for (let i = 0; i < PIXELS; i++) out[i] = (1 - time) * clean[i] + time * noise[i];
    }
    return out;
  }

  /** Draw from the static with this seed. 2020 also takes fresh static from the same seed at every stop. */
  draw(seed: number, word: number, push: number, stops: number): Moment[] {
    const source = new Static(seed);
    let x = source.picture(PIXELS);
    const times = timeline(this.recipe, stops);
    const moments: Moment[] = [];
    times.forEach((time, i) => {
      const answer = this.guided(x, time, word, push);
      const guess = this.guessFrom(x, time, answer);
      moments.push({ time, picture: x, guess });
      const next = new Float64Array(PIXELS);
      if (this.recipe === "2020") {
        const kept = keptAt(time);
        const before = i + 1 < times.length ? keptAt(times[i + 1]) : 1;
        const beta = 1 - kept / before;
        const towardsGuess = (Math.sqrt(before) * beta) / (1 - kept);
        const towardsNow = (Math.sqrt(1 - beta) * (1 - before)) / (1 - kept);
        const spread = Math.sqrt((beta * (1 - before)) / (1 - kept));
        const fresh = i + 1 < times.length ? source.picture(PIXELS) : null;
        for (let p = 0; p < PIXELS; p++) next[p] = towardsGuess * guess[p] + towardsNow * x[p] + (fresh ? spread * fresh[p] : 0);
      } else {
        const following = i + 1 < times.length ? times[i + 1] : 0;
        for (let p = 0; p < PIXELS; p++) next[p] = x[p] - (time - following) * answer[p];
      }
      x = next;
    });
    const done = x.map(clip);
    moments.push({ time: 0, picture: done, guess: done });
    return moments;
  }
}

function silu(v: number): number {
  return v / (1 + Math.exp(-v));
}

/** out += x times a table of weights with `columns` columns. */
function addTimes(out: Float64Array, x: ArrayLike<number>, table: Float32Array, columns: number): void {
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (v === 0) continue;
    for (let j = 0, at = i * columns; j < columns; j++) out[j] += v * table[at + j];
  }
}
