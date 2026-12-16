import type { Journey, StationData } from "@glassbox/api-client";

import { api } from "./api";

/** Known journeys and their station order, so pages can be pre-rendered. The API is the source of truth. */
export const JOURNEYS: Record<string, readonly string[]> = {
  "house-prices": ["data", "clean", "features", "train", "evaluate", "predict"],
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
