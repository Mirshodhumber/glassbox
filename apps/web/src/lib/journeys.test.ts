import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { JOURNEYS, STATION_TITLES, stationTitle } from "./journeys";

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
    expect(stationTitle("digits", "network")).toBe("The network");
    expect(stationTitle("nowhere", "mystery")).toBe("Mystery");
  });
});
