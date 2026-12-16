import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { JOURNEYS } from "../lib/journeys";
import { hasNarration } from "./narration";
import { contentPath, REPO_ROOT } from "./paths";

const read = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

/** Code fences that name the file they quote: ```python title="apps/api/…/model.py" */
function quotedSnippets(mdx: string): { file: string; code: string }[] {
  const fence = /^```\w*\s+title="([^"]+)"[^\n]*\n([\s\S]*?)\n```/gm;
  return [...mdx.matchAll(fence)].map(([, file, code]) => ({ file, code }));
}

const stations = Object.entries(JOURNEYS).flatMap(([slug, list]) => list.map((station) => ({ slug, station })));

describe("journey narration", () => {
  it("finds the repository root", () => {
    expect(existsSync(fileURLToPath(new URL("package.json", REPO_ROOT)))).toBe(true);
  });

  describe.each(stations)("$slug / $station", ({ slug, station }) => {
    const path = contentPath(slug, station);

    it("has an MDX file, wired into the site", () => {
      expect(existsSync(path)).toBe(true);
      expect(hasNarration(slug, station)).toBe(true);
    });

    it("has one Go deeper panel with math and code", () => {
      const mdx = read(path);
      const panels = mdx.match(/<GoDeeper>[\s\S]*?<\/GoDeeper>/g) ?? [];
      expect(panels).toHaveLength(1);
      expect(panels[0]).toMatch(/\$\$[\s\S]+?\$\$/);
      expect(panels[0]).toMatch(/```\w+/);
      expect(mdx).toMatch(/<LookFor>[\s\S]+?<\/LookFor>/);
    });

    it("quotes real code, word for word", () => {
      const snippets = quotedSnippets(read(path));
      expect(snippets.length).toBeGreaterThan(0);
      for (const { file, code } of snippets) {
        const source = fileURLToPath(new URL(file, REPO_ROOT));
        expect(existsSync(source), `${file} exists`).toBe(true);
        expect(read(source), `${station}.mdx quotes ${file} exactly`).toContain(code);
      }
    });
  });
});
