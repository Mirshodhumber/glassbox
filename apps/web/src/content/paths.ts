import { fileURLToPath } from "node:url";

/** The monorepo root, where `content/` and the API source live. Used by tests, never in the browser. */
export const REPO_ROOT = new URL("../../../../", import.meta.url);

export function contentPath(slug: string, station: string): string {
  return fileURLToPath(new URL(`content/journeys/${slug}/${station}.mdx`, REPO_ROOT));
}
