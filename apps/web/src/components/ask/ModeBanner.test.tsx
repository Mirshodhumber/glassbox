import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ModeBanner } from "./ModeBanner";

describe("ModeBanner", () => {
  it("names the model when answers are live", () => {
    const html = renderToStaticMarkup(<ModeBanner mode="live" model="claude-sonnet-5-5" questionsPerHour={10} recordings={0} />);
    expect(html).toContain("Claude Sonnet 5.5");
    expect(html).toContain("10 questions an hour");
  });

  it("offers recordings once the budget is spent", () => {
    const html = renderToStaticMarkup(<ModeBanner mode="replay" model="claude-sonnet-5-5" questionsPerHour={10} recordings={4} />);
    expect(html).toContain("budget");
    expect(html).toContain("recorded answer");
  });

  it("explains when live answers are off, with or without recordings", () => {
    const withRecordings = renderToStaticMarkup(<ModeBanner mode="off" model={null} questionsPerHour={10} recordings={2} />);
    expect(withRecordings).toContain("switched off");
    expect(withRecordings).toContain("recorded answer");
    const without = renderToStaticMarkup(<ModeBanner mode="off" model={null} questionsPerHour={10} recordings={0} />);
    expect(without).toContain("No answers have been recorded");
  });
});
