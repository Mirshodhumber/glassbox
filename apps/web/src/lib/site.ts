export const GITHUB_URL = "https://github.com/Mirshodhumber/glassbox";

/** A link to a file in the repository, on the main branch. */
export function sourceUrl(path: string): string {
  return `${GITHUB_URL}/blob/main/${path.replace(/^\/+/, "")}`;
}
