import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SceneView } from "./Scene3D";

const env = { webgl: true as boolean | null, wide: true as boolean | null, reducedMotion: false };

vi.mock("@/hooks/useWebGL", () => ({ useWebGL: () => env.webgl }));
vi.mock("@/hooks/useMediaQuery", () => ({
  useMediaQuery: () => env.wide,
  useReducedMotion: () => env.reducedMotion,
}));

const { Scene3D } = await import("./Scene3D");

function render() {
  const views: SceneView[] = [];
  const html = renderToStaticMarkup(
    <Scene3D
      label="Test scene"
      description="The scene in words."
      fallback={<p>FALLBACK-2D</p>}
      controls={<button type="button">A control</button>}
      scene={(view) => {
        views.push(view);
        return <p>SCENE-3D</p>;
      }}
    />,
  );
  return { html, views };
}

describe("Scene3D", () => {
  beforeEach(() => {
    env.webgl = true;
    env.wide = true;
    env.reducedMotion = false;
  });

  it("shows the 3D scene, auto-rotating, when WebGL works on a wide screen", () => {
    const { html, views } = render();
    expect(html).toContain("SCENE-3D");
    expect(html).not.toContain("FALLBACK-2D");
    expect(html).toContain("Pause");
    expect(html).toContain("Show 2D");
    expect(views).toEqual([{ autoRotate: true, reducedMotion: false }]);
  });

  it("shows the 2D chart and never renders the scene without WebGL", () => {
    env.webgl = false;
    const { html, views } = render();
    expect(html).toContain("FALLBACK-2D");
    expect(html).not.toContain("SCENE-3D");
    expect(html).not.toContain("Show 2D");
    expect(views).toEqual([]);
  });

  it("shows the 2D chart on a narrow screen", () => {
    env.wide = false;
    const { html, views } = render();
    expect(html).toContain("FALLBACK-2D");
    expect(views).toEqual([]);
  });

  it("does not auto-rotate, and offers no rotate button, under reduced motion", () => {
    env.reducedMotion = true;
    const { html, views } = render();
    expect(html).toContain("SCENE-3D");
    expect(html).not.toContain("Pause");
    expect(views).toEqual([{ autoRotate: false, reducedMotion: true }]);
  });

  it("keeps the controls and the description in every mode", () => {
    for (const webgl of [true, false]) {
      env.webgl = webgl;
      const { html } = render();
      expect(html).toContain("A control");
      expect(html).toContain("The scene in words.");
    }
  });

  it("shows a placeholder, neither 2D nor 3D, until it knows what the browser can do", () => {
    env.webgl = null;
    const { html, views } = render();
    expect(html).not.toContain("FALLBACK-2D");
    expect(html).not.toContain("SCENE-3D");
    expect(views).toEqual([]);
  });
});
