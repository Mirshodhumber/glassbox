import { type Moment, Painter } from "./engine";

const drawings = new WeakMap<Painter, Map<string, Moment[]>>();
const KEEP = 64;

/** A drawing, worked out once and kept: dragging a slider shouldn't make the machine draw it again. */
export function drawing(painter: Painter, seed: number, word: number, push: number, stops: number): Moment[] {
  let kept = drawings.get(painter);
  if (!kept) drawings.set(painter, (kept = new Map()));
  const key = `${seed}|${word}|${push}|${stops}`;
  let found = kept.get(key);
  if (!found) {
    found = painter.draw(seed, word, push, stops);
    if (kept.size >= KEEP) kept.delete(kept.keys().next().value as string);
    kept.set(key, found);
  }
  return found;
}
