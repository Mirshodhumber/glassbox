import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The look lives in named colours (app/globals.css), so both themes and every page change together.
 * This keeps stock palette classes, and the decoration the redesign removed, from creeping back in.
 */
const SRC = join(__dirname);
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((f) => /\.tsx$/.test(f) && !f.includes(".test."))
  .map((f) => ({ name: f.replaceAll("\\", "/"), text: readFileSync(join(SRC, f), "utf8") }));

const BANNED: [string, RegExp][] = [
  ["a stock palette colour", /\b(?:bg|text|ring|border|fill|stroke|from|via|to|accent|divide)-(?:zinc|slate|gray|neutral|stone|violet|purple|indigo|blue|sky|cyan|teal|emerald|green|amber|orange|rose|pink|red|white|black)(?:-\d+)?(?:\/|\b)/],
  ["a gradient, glow or blur", /\b(?:bg-gradient|bg-linear|blur-|shadow-(?:sm|md|lg|xl|2xl)|backdrop-)/],
  ["a capital-letter label", /\buppercase\b/],
  ["an arrow on a link", /[→↗]\s*<\/(?:Link|a)>/],
];

describe("the look", () => {
  it("reads every component", () => expect(files.length).toBeGreaterThan(60));
  it.each(BANNED)("never uses %s", (_, pattern) => {
    expect(files.filter((f) => pattern.test(f.text)).map((f) => `${f.name}: ${f.text.match(pattern)?.[0]}`)).toEqual([]);
  });
});
