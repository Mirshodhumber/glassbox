/** Colours inside the 3D scenes. The stage is dark glass in both themes, so these never change. */
export const STAGE = {
  grid: "#2f6b5b",
  gridFaint: "#1c4a3e",
  line: "#5d9987",
  label: "#a9cfc1",
  labelStrong: "#e6f5ee",
  chosen: "#ffc21a",
} as const;

type Hsl = [number, number, number];

/** What the machine chose: the same yellow as everywhere else. */
export const CHOSEN: Hsl = [44, 1, 0.55];
export const QUIET: Hsl = [162, 0.2, 0.45];
/** Pushed the answer up, and pushed it down. */
export const UP: Hsl = [162, 0.55, 0.62];
export const DOWN: Hsl = [336, 0.72, 0.62];
export const BASE: Hsl = [160, 0.35, 0.9];
