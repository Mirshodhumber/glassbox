import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Engine, type ModelFile } from "./engine";

/** The real model, read from disk. For tests only. */
export function loadEngine(): Engine {
  const path = fileURLToPath(new URL("../../../public/model/mini.json", import.meta.url));
  return new Engine(JSON.parse(readFileSync(path, "utf8")) as ModelFile);
}
