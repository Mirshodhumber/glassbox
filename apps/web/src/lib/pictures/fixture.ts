import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Painter, type PictureFile, type Recipe } from "./engine";

/** A real picture model, read from disk. For tests only. */
export function loadPainter(recipe: Recipe): Painter {
  const path = fileURLToPath(new URL(`../../../public/model/picture-${recipe}.json`, import.meta.url));
  return new Painter(JSON.parse(readFileSync(path, "utf8")) as PictureFile);
}
