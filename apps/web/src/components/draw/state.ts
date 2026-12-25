import type { Painter } from "@/lib/pictures/engine";

export const EXAMPLE_PROMPT = "a seven";
export const EXAMPLE_SEED = 42;
/** Stops on most steps: enough for a clean picture, few enough to follow one by one. */
export const STOPS = 20;
/** Step 1: the stop at which the half-drawn picture is shown. */
export const HALFWAY = 9;
/** Step 8: the numbers of stops to compare, as the handwriting machine was tested on them. */
export const COMPARE = [1, 2, 4, 8, 16, 32, 64] as const;
export const GRID = 8;

export type DrawState = {
  step: number;
  /** Step 1: which number the visitor thinks is hiding. */
  guess: string;
  /** What the visitor asked it to draw. */
  prompt: string;
  /** How hard it follows the words: 0 ignores them, 1 is as trained, more pushes further. */
  push: number;
  seed: number;
  /** Step 3: which real digit is spoiled, and how much static is in it (0 to 1). */
  example: number;
  spoiled: number;
  /** Step 4: which stop is shown, and whether it is playing. */
  stop: number;
  playing: boolean;
  /** Step 6: the first of the eight seeds shown. */
  gridSeed: number;
  /** Step 7: which saved moment of training is shown. */
  learned: number;
  /** Step 8: which entry of COMPARE is shown. */
  compared: number;
};

export const START: DrawState = {
  step: 0,
  guess: "",
  prompt: EXAMPLE_PROMPT,
  push: 3,
  seed: EXAMPLE_SEED,
  example: 7,
  spoiled: 0.5,
  stop: 0,
  playing: false,
  gridSeed: 100,
  learned: 0,
  compared: 0,
};

/** Moving to another step keeps the words, the dial and the static, and stops anything playing. */
export const atStep = (state: DrawState, step: number): DrawState => ({ ...state, step, stop: 0, playing: false });

export type Scene = {
  painter: Painter;
  /** The 2020 model, once it has loaded; only the comparison step needs it. */
  older: Painter | null;
  olderFailed: boolean;
  state: DrawState;
  set: (change: Partial<DrawState>) => void;
};
