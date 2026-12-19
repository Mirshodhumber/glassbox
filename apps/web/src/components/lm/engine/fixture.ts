import type { EnginePartOut, EngineRun, EngineStepOut } from "@glassbox/api-client";

const KEYS = [
  "embed",
  ...[1, 2].flatMap((n) => ["norm1", "attention", "add1", "norm2", "feed_forward", "add2"].map((k) => `l${n}.${k}`)),
  "final_norm",
  "scores",
  "pick",
];

const vec = (seed: number) => Array.from({ length: 64 }, (_, i) => Math.sin(seed + i) * (i % 7));

function part(key: string, index: number, position: number): EnginePartOut {
  const hasVector = key !== "scores" && key !== "pick";
  return {
    key,
    title: key.startsWith("l") && key.includes(".") ? `Layer ${key[1]} · ${key.split(".")[1]}` : key,
    vector: hasVector ? vec(index + position) : null,
    token_row: key === "embed" ? vec(100) : null,
    position_row: key === "embed" ? vec(200) : null,
    heads: key.endsWith("attention") ? Array.from({ length: 4 }, () => Array.from({ length: position + 1 }, () => 1 / (position + 1))) : null,
    neurons: key.endsWith("feed_forward") ? Array.from({ length: 256 }, (_, i) => (i % 9) - 2) : null,
    multiply_adds: 100 + index,
    ms: 0.05,
  };
}

function step(position: number, tokenIn: { id: number; text: string }, picked: { id: number; text: string }, draw: number | null): EngineStepOut {
  const parts = KEYS.map((k, i) => part(k, i, position));
  const top = [
    { ...picked, score: 9.1, probability: 0.6 },
    { id: 7, text: " the", score: 7.2, probability: 0.25 },
    { id: 8, text: " and", score: 5.5, probability: 0.1 },
  ];
  return { position, token_in: tokenIn, parts, top, picked: top[0], draw, multiply_adds: parts.reduce((s, p) => s + p.multiply_adds, 0) };
}

/** A two-token run shaped exactly like the API's, small enough to read in a test. */
export function fakeRun(draw: number | null = null): EngineRun {
  return {
    model: "tiny-transformer",
    run_id: "run1",
    prompt: [
      { id: 1, text: "Once" },
      { id: 2, text: " upon" },
    ],
    truncated: false,
    steps: [step(1, { id: 2, text: " upon" }, { id: 3, text: " a" }, draw), step(2, { id: 3, text: " a" }, { id: 4, text: " time" }, draw)],
    stopped: "length",
    text: " a time",
    prefill_multiply_adds: 500,
    compute_ms: 1.5,
    temperature: draw === null ? 0 : 1,
  };
}
