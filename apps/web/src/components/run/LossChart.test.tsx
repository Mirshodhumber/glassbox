import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LossChart } from "./LossChart";

describe("LossChart", () => {
  it("says why it is empty", () => {
    const html = renderToStaticMarkup(<LossChart points={[]} total={564} unit="batch" empty="before the first batch" />);
    expect(html).toContain("before the first batch");
    expect(html).not.toContain("<circle");
  });

  it("waits by default", () => {
    expect(renderToStaticMarkup(<LossChart points={[]} total={10} />)).toContain("waiting…");
  });
});
