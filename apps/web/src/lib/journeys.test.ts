import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchJourney, fetchStation, JOURNEYS, LESSON_FAILED, STATION_TITLES, stationTitle } from "./journeys";

// The API labels its search corpus with each station's real title, so it doubles as the source to check against.
const corpus: { id: string; journey: string; station: string; title: string }[] = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../../api/src/glassbox_api/assistant/corpus.json", import.meta.url)), "utf-8"),
);

describe("station titles", () => {
  it("names every station of every journey", () => {
    for (const [slug, stations] of Object.entries(JOURNEYS)) {
      expect(Object.keys(STATION_TITLES[slug] ?? {})).toEqual([...stations]);
    }
  });

  it("match the titles the API gives each station", () => {
    // Each station's overview chunk carries its bare title; later sections append theirs.
    const overviews = corpus.filter((chunk) => chunk.id.endsWith("#overview"));
    expect(overviews).toHaveLength(Object.values(JOURNEYS).flat().length);
    for (const chunk of overviews) expect(STATION_TITLES[chunk.journey]?.[chunk.station]).toBe(chunk.title);
  });

  it("fall back to the slug for an unknown station", () => {
    expect(stationTitle("digits", "network")).toBe("How it sees");
    expect(stationTitle("nowhere", "mystery")).toBe("Mystery");
  });
});

const lesson = (path: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../public/lessons/${path}.json`, import.meta.url)), "utf-8"));

describe("lesson files", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("list the same stations, in the same order, as the pages", () => {
    for (const [slug, stations] of Object.entries(JOURNEYS)) {
      expect(lesson(slug).stations.map((s: { slug: string }) => s.slug)).toEqual([...stations]);
      for (const station of stations) expect(lesson(`${slug}/${station}`).kind).toBeTruthy();
    }
  });

  it("come from the site itself, never from the API", async () => {
    const fetched = vi.fn<(url: string) => Promise<Response>>(async () => Response.json({ kind: "data" }));
    vi.stubGlobal("fetch", fetched);
    await fetchJourney("digits");
    await fetchStation("digits", "train");
    expect(fetched.mock.calls.map(([url]) => url)).toEqual(["/lessons/digits.json", "/lessons/digits/train.json"]);
  });

  it("say what went wrong", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    await expect(fetchStation("digits", "nope")).rejects.toThrow("Station not found.");
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
    await expect(fetchJourney("digits")).rejects.toThrow(LESSON_FAILED);
  });
});
