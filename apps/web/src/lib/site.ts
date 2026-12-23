export const GITHUB_URL = "https://github.com/Mirshodhumber/glassbox";

/** What the site is, in one line. */
export const TAGLINE = "A tiny cousin of ChatGPT that you can see inside";

/** Off where the API has no model key and no recorded answers, so nothing links to an empty page. */
export const ASK_ON = process.env.NEXT_PUBLIC_ASK !== "off";

/** A link to a file in the repository, on the main branch. */
export function sourceUrl(path: string): string {
  return `${GITHUB_URL}/blob/main/${path.replace(/^\/+/, "")}`;
}
