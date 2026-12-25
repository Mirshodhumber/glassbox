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
    data: "What it learned from",
    clean: "Bad rows out",
    features: "Better clues",
    train: "How it learned",
    evaluate: "How far off it is",
    predict: "Your turn",
  },
  digits: {
    data: "What it learned from",
    prepare: "A first look",
    network: "How it sees",
    train: "How it learned",
    evaluate: "How often it's wrong",
    predict: "Your turn",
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
  title: string;
  /** One line for lists and search results. */
  blurb: string;
};

/** What pages need before the lesson files load: titles for metadata, lists and navigation. */
export const JOURNEY_META: Record<string, JourneyMeta> = {
  digits: {
    title: "It reads handwriting",
    blurb: "Draw a number with your mouse or finger. The machine looks for strokes and corners, then says which digit it sees.",
  },
  "house-prices": {
    title: "It guesses house prices",
    blurb: "It read 15,660 neighbourhoods from the 1990 US census and learned what makes homes cost more. Move the sliders and it names a price.",
  },
  "language-model": {
    title: "The word machine, part by part",
    blurb: "The machine from the home page with nothing left out: its stories, its pieces, its training and all sixteen parts of the engine.",
  },
};

/** The machines beside the language model, in the order they are listed. */
export const MACHINES = ["digits", "house-prices"] as const;

/** The picture machine is a tour of its own, like the home page, rather than a six-station journey. */
export const PICTURE_MACHINE = {
  href: "/draw",
  title: "It draws from a word",
  blurb: "Tell it a number and watch it clean a handwritten one out of static, then see why newer picture machines need fewer steps.",
} as const;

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
