import type { Journey, StationData } from "@glassbox/api-client";

import { api } from "./api";

/** Known journeys and their station order, so pages can be pre-rendered. The API is the source of truth. */
export const JOURNEYS: Record<string, readonly string[]> = {
  "house-prices": ["data", "clean", "features", "train", "evaluate", "predict"],
  digits: ["data", "prepare", "network", "train", "evaluate", "predict"],
  "language-model": ["stories", "tokens", "learning", "engine"],
};

/** Each station's title, in station order, for tab titles before the API answers. Checked against the API in tests. */
export const STATION_TITLES: Record<string, Record<string, string>> = {
  "house-prices": {
    data: "The data",
    clean: "Cleaning",
    features: "Features",
    train: "Training",
    evaluate: "Evaluation",
    predict: "Prediction",
  },
  digits: {
    data: "The digits",
    prepare: "Pixels",
    network: "The network",
    train: "Learning",
    evaluate: "Testing",
    predict: "Your digit",
  },
  "language-model": {
    stories: "The stories",
    tokens: "Tokens",
    learning: "Learning",
    engine: "The engine",
  },
};

export const stationTitle = (slug: string, station: string): string =>
  STATION_TITLES[slug]?.[station] ?? station.charAt(0).toUpperCase() + station.slice(1);

export type JourneyMeta = {
  number: number;
  title: string;
  /** One line for cards and search results. */
  blurb: string;
  /** What kind of data and model, in a few words. */
  kind: string;
};

/** What pages need before the API answers: titles for metadata, cards and navigation. */
export const JOURNEY_META: Record<string, JourneyMeta> = {
  "house-prices": {
    number: 1,
    title: "Predict house prices",
    blurb: "Follow a linear regression from raw 1990 census data to an explained price, station by station.",
    kind: "Tables · linear regression",
  },
  digits: {
    number: 2,
    title: "Read handwritten digits",
    blurb: "Watch a small convolutional network learn to read handwriting, then draw a digit and follow it through every layer.",
    kind: "Images · convolutional network",
  },
  "language-model": {
    number: 3,
    title: "How a language model writes",
    blurb: "Open up a tiny transformer trained on children's stories and follow every calculation that picks the next word.",
    kind: "Text · tiny transformer",
  },
};

export class ApiError extends Error {}

export const UNREACHABLE = "Can't reach the Glassbox API right now. If it was asleep, it takes about a minute to wake up.";

export async function fetchJourney(slug: string): Promise<Journey> {
  const { data, error } = await api
    .GET("/api/v1/journeys/{slug}", { params: { path: { slug } } })
    .catch(() => ({ data: undefined, error: { detail: UNREACHABLE } }));
  if (!data) throw new ApiError((error as { detail?: string } | undefined)?.detail ?? "Journey not found.");
  return data;
}

export async function fetchStation(slug: string, station: string): Promise<StationData> {
  const { data, error } = await api
    .GET("/api/v1/journeys/{slug}/stations/{station}", { params: { path: { slug, station } } })
    .catch(() => ({ data: undefined, error: { detail: UNREACHABLE } }));
  if (!data) throw new ApiError((error as { detail?: string } | undefined)?.detail ?? "Station not found.");
  return data;
}
