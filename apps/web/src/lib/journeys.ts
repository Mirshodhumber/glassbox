import type { Journey, StationData } from "@glassbox/api-client";

/** Known journeys and their station order, so pages can be pre-rendered. Checked against the lesson files in tests. */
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

export const UNREACHABLE = "Can't reach the live server right now. If it was asleep, it takes a minute or two to wake up.";

export const LESSON_FAILED = "This lesson's data didn't load. Check your connection and try again.";

/** Lesson data is exported from the API and ships with the site, so pages open even while the API sleeps. */
async function fetchLesson<T>(path: string, missing: string): Promise<T> {
  const response = await fetch(`/lessons/${path}.json`).catch(() => null);
  if (!response) throw new ApiError(LESSON_FAILED);
  if (!response.ok) throw new ApiError(response.status === 404 ? missing : LESSON_FAILED);
  return (await response.json()) as T;
}

export const fetchJourney = (slug: string): Promise<Journey> =>
  fetchLesson(encodeURIComponent(slug), "Journey not found.");

export const fetchStation = (slug: string, station: string): Promise<StationData> =>
  fetchLesson(`${encodeURIComponent(slug)}/${encodeURIComponent(station)}`, "Station not found.");
