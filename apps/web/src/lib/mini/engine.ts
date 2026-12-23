/**
 * The tiny language model that Glassbox trained in Python, running in the browser.
 *
 * One piece at a time: its row of 64 numbers, then two halves that each look back at the earlier
 * pieces and work on what they found, then a score for all 1,024 pieces. Nothing here is approximated
 * for show; `engine.test.ts` checks it against the Python model's own answers.
 */

const WIDTH = 64;
const HALVES = 2;
const HEADS = 4;
const HEAD_WIDTH = WIDTH / HEADS;
const SWITCHES = 256;
export const PIECES = 1024;
/** The most pieces it can hold at once. */
export const CONTEXT = 64;
/** The piece that means "the story is over". */
export const END = PIECES - 1;

export type Checkpoint = { step: number; loss: number; text: string };

/** What `export_browser_model.py` writes to `/model/mini.json`. */
export type ModelFile = {
  weights: number;
  tensors: Record<string, { shape: number[]; at: number }>;
  merges: [number, number][];
  learningPrompt: string;
  learning: Checkpoint[];
  float16: string;
};

/** What happened to the last piece on its way through. */
export type Reading = {
  /** Its 64 numbers before the first half. */
  start: Float32Array;
  /** For each half, for each of its four looks: how much was taken from every piece so far. */
  looks: number[][][];
  /** Its 64 numbers after each part: looking back, working it out, and both again. */
  after: Float32Array[];
  /** For each half, its 256 switches. */
  switches: Float32Array[];
  /** Its 64 numbers at the end, which hold the guess. */
  end: Float32Array;
};

export type Chance = { id: number; p: number; text: string };

function halfToNumber(h: number): number {
  const sign = h & 0x8000 ? -1 : 1;
  const exponent = (h >> 10) & 31;
  const fraction = h & 1023;
  return exponent === 0 ? sign * fraction * 2 ** -24 : sign * (1 + fraction / 1024) * 2 ** (exponent - 15);
}

function unpack(base64: string): Float32Array {
  const raw = atob(base64);
  const out = new Float32Array(raw.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = halfToNumber(raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8));
  return out;
}

/** Shift to mean 0 and spread 1, then apply the learned scale and offset. */
function normalise(x: Float32Array, gain: Float32Array, offset: Float32Array): Float32Array {
  let mean = 0;
  let spread = 0;
  for (const v of x) mean += v / WIDTH;
  for (const v of x) spread += (v - mean) ** 2 / WIDTH;
  const scale = 1 / Math.sqrt(spread + 1e-5);
  return x.map((v, i) => (v - mean) * scale * gain[i] + offset[i]);
}

/** A row of numbers times a table of weights. */
function times(x: Float32Array, table: Float32Array, columns: number): Float32Array {
  const out = new Float32Array(columns);
  for (let i = 0; i < x.length; i++) {
    for (let j = 0, at = i * columns; j < columns; j++) out[j] += x[i] * table[at + j];
  }
  return out;
}

const plus = (a: Float32Array, b: Float32Array): Float32Array => a.map((v, i) => v + b[i]);

/** GELU, in the same approximation the Python model uses. */
const gelu = (v: number): number => 0.5 * v * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (v + 0.044715 * v ** 3)));

const pairKey = (a: number, b: number): number => a * 2048 + b;

export class Engine {
  readonly weights: number;
  readonly learning: Checkpoint[];
  readonly learningPrompt: string;
  private readonly tables: Record<string, Float32Array> = {};
  private readonly ranks: Map<number, number>;
  private readonly names: string[];

  constructor(file: ModelFile) {
    this.weights = file.weights;
    this.learning = file.learning;
    this.learningPrompt = file.learningPrompt;
    const all = unpack(file.float16);
    for (const [name, { shape, at }] of Object.entries(file.tensors)) {
      this.tables[name] = all.subarray(at, at + shape.reduce((a, b) => a * b, 1));
    }
    this.ranks = new Map(file.merges.map(([a, b], rank) => [pairKey(a, b), rank]));
    const bytes: number[][] = Array.from({ length: 256 }, (_, byte) => [byte]);
    for (const [a, b] of file.merges) bytes.push([...bytes[a], ...bytes[b]]);
    const decoder = new TextDecoder();
    this.names = Array.from({ length: PIECES }, (_, id) => (bytes[id] ? decoder.decode(new Uint8Array(bytes[id])) : ""));
  }

  /** The text a piece stands for; empty for the end of a story. */
  text(id: number): string {
    return this.names[id] ?? "";
  }

  /** Cut text into pieces: start from single bytes and join the pairs it learned to join, commonest first. */
  encode(text: string): number[] {
    const words = text.match(/ ?[A-Za-z]+| ?[0-9]+| ?[^\sA-Za-z0-9]+|\s+(?!\S)|\s+/g) ?? [];
    const encoder = new TextEncoder();
    return words.flatMap((word) => {
      let ids = [...encoder.encode(word)];
      while (ids.length > 1) {
        let best = Infinity;
        for (let i = 0; i + 1 < ids.length; i++) best = Math.min(best, this.ranks.get(pairKey(ids[i], ids[i + 1])) ?? Infinity);
        if (best === Infinity) break;
        const joined: number[] = [];
        for (let i = 0; i < ids.length; i++) {
          if (i + 1 < ids.length && this.ranks.get(pairKey(ids[i], ids[i + 1])) === best) {
            joined.push(256 + best);
            i++;
          } else joined.push(ids[i]);
        }
        ids = joined;
      }
      return ids;
    });
  }

  /** A piece's own row of 64 numbers, before the machine does anything with it. */
  row(id: number): Float32Array {
    return this.tables.tok_emb.subarray(id * WIDTH, (id + 1) * WIDTH);
  }

  /**
   * Run the pieces through the machine and return what happened to the last one. `covered` holds
   * places it isn't allowed to look back at.
   */
  read(ids: readonly number[], covered: ReadonlySet<number> = new Set()): Reading {
    if (ids.length === 0 || ids.length > CONTEXT) throw new RangeError(`It reads 1 to ${CONTEXT} pieces, not ${ids.length}.`);
    const keys: Float32Array[][] = [[], []];
    const values: Float32Array[][] = [[], []];
    let reading: Reading | null = null;
    ids.forEach((id, place) => {
      reading = this.readOne(id, place, keys, values, covered);
    });
    return reading!;
  }

  private readOne(id: number, place: number, keys: Float32Array[][], values: Float32Array[][], covered: ReadonlySet<number>): Reading {
    const start = plus(this.row(id), this.tables.pos_emb.subarray(place * WIDTH, (place + 1) * WIDTH));
    const looks: number[][][] = [];
    const after: Float32Array[] = [];
    const switches: Float32Array[] = [];
    let x = start;
    for (let half = 0; half < HALVES; half++) {
      const table = (name: string) => this.tables[`l${half}.${name}`];

      const ready = normalise(x, table("ln1_g"), table("ln1_b"));
      const query = times(ready, table("wq"), WIDTH);
      keys[half].push(times(ready, table("wk"), WIDTH));
      values[half].push(times(ready, table("wv"), WIDTH));
      const mixed = new Float32Array(WIDTH);
      looks.push(
        Array.from({ length: HEADS }, (_, head) => {
          const from = head * HEAD_WIDTH;
          const scores = keys[half].map((key, j) => {
            if (covered.has(j) && j !== place) return -Infinity;
            let score = 0;
            for (let i = from; i < from + HEAD_WIDTH; i++) score += query[i] * key[i];
            return score / Math.sqrt(HEAD_WIDTH);
          });
          const shares = softmax(scores);
          shares.forEach((share, j) => {
            for (let i = from; i < from + HEAD_WIDTH; i++) mixed[i] += share * values[half][j][i];
          });
          return shares;
        }),
      );
      x = plus(x, times(mixed, table("wo"), WIDTH));
      after.push(x);

      const on = times(normalise(x, table("ln2_g"), table("ln2_b")), table("w1"), SWITCHES).map(gelu);
      switches.push(on);
      x = plus(x, times(on, table("w2"), WIDTH));
      after.push(x);
    }
    return { start, looks, after, switches, end: x };
  }

  /** The chance of every piece coming next, from a piece's 64 numbers. `heat` above 1 evens them out. */
  chances(x: Float32Array, heat = 1): number[] {
    const final = normalise(x, this.tables.lnf_g, this.tables.lnf_b);
    const table = this.tables.tok_emb;
    const scores = Array.from({ length: PIECES }, (_, id) => {
      let score = 0;
      for (let i = 0; i < WIDTH; i++) score += table[id * WIDTH + i] * final[i];
      return score / heat;
    });
    return softmax(scores);
  }

  best(chances: readonly number[], n = 5): Chance[] {
    return chances
      .map((p, id) => ({ id, p, text: this.text(id) }))
      .sort((a, b) => b.p - a.p)
      .slice(0, n);
  }
}

function softmax(scores: readonly number[]): number[] {
  const top = Math.max(...scores);
  const raised = scores.map((s) => Math.exp(s - top));
  const sum = raised.reduce((a, b) => a + b, 0);
  return raised.map((v) => v / sum);
}
