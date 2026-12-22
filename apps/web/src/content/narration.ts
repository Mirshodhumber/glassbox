import type { MDXContent } from "mdx/types";

type Loader = () => Promise<{ default: MDXContent }>;

/**
 * Narration for every station, written in MDX under `/content` and compiled at build time, so it is
 * plain HTML in the page: readable with the API down, by screen readers and by search engines.
 */
const NARRATION: Record<string, Record<string, Loader>> = {
  "house-prices": {
    data: () => import("../../../../content/journeys/house-prices/data.mdx"),
    clean: () => import("../../../../content/journeys/house-prices/clean.mdx"),
    features: () => import("../../../../content/journeys/house-prices/features.mdx"),
    train: () => import("../../../../content/journeys/house-prices/train.mdx"),
    evaluate: () => import("../../../../content/journeys/house-prices/evaluate.mdx"),
    predict: () => import("../../../../content/journeys/house-prices/predict.mdx"),
  },
  digits: {
    data: () => import("../../../../content/journeys/digits/data.mdx"),
    prepare: () => import("../../../../content/journeys/digits/prepare.mdx"),
    network: () => import("../../../../content/journeys/digits/network.mdx"),
    train: () => import("../../../../content/journeys/digits/train.mdx"),
    evaluate: () => import("../../../../content/journeys/digits/evaluate.mdx"),
    predict: () => import("../../../../content/journeys/digits/predict.mdx"),
  },
  "language-model": {
    stories: () => import("../../../../content/journeys/language-model/stories.mdx"),
    tokens: () => import("../../../../content/journeys/language-model/tokens.mdx"),
    learning: () => import("../../../../content/journeys/language-model/learning.mdx"),
    engine: () => import("../../../../content/journeys/language-model/engine.mdx"),
  },
};

export function hasNarration(slug: string, station: string): boolean {
  return Boolean(NARRATION[slug]?.[station]);
}

export async function loadNarration(slug: string, station: string): Promise<MDXContent | null> {
  const load = NARRATION[slug]?.[station];
  return load ? (await load()).default : null;
}
