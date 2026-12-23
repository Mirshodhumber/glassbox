import type { Engine } from "@/lib/mini/engine";
import type { Sentence } from "@/lib/mini/words";

export const EXAMPLE = "Lily was scared. Her mom gave her a big";

export type TourState = {
  step: number;
  text: string;
  guess: string;
  /** Step 3: the word being cut. */
  cutWord: string;
  /** Step 4: the place whose numbers are shown; the last word when nothing was tapped. */
  tapped: number | null;
  /** Step 5: the place the machine may not look at. */
  covered: number | null;
  /** Step 6: which of the five moments is open. */
  moment: number;
  /** Steps 7 and 8: how adventurous the pick is. */
  heat: number;
  picked: { id: number; word: string; random: number } | null;
  /** Step 8: the pieces it has written, whether it is writing now, and the piece that was tapped. */
  story: number[];
  writing: boolean;
  opened: number | null;
  /** Step 9: which saved moment of training is shown. */
  learned: number;
};

export const START: TourState = {
  step: 0,
  text: EXAMPLE,
  guess: "",
  cutWord: "unhappiness",
  tapped: null,
  covered: null,
  moment: 4,
  heat: 0.8,
  picked: null,
  story: [],
  writing: false,
  opened: null,
  learned: 0,
};

/** Moving to another step keeps the sentence, the guess and the dials, and clears what was tapped. */
export const atStep = (state: TourState, step: number): TourState => ({
  ...state,
  step,
  tapped: null,
  covered: null,
  moment: START.moment,
  story: [],
  writing: false,
  opened: null,
});

export type Scene = {
  engine: Engine;
  sentence: Sentence;
  state: TourState;
  set: (change: Partial<TourState>) => void;
};
