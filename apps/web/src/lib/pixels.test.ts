import { describe, expect, it } from "vitest";

import { decodePixels, encodePixels, inkFromCanvas } from "./pixels";

describe("pixels", () => {
  it("decodes base64 bytes back to the same values", () => {
    const values = Uint8Array.from([0, 1, 127, 128, 254, 255]);
    expect([...decodePixels(encodePixels(values))]).toEqual([...values]);
  });

  it("shrinks a canvas to a grid by averaging each block's brightness", () => {
    // A 4x4 RGBA canvas: the top-left 2x2 block is white, the rest black.
    const rgba = new Uint8ClampedArray(4 * 4 * 4);
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const i = (y * 4 + x) * 4;
      rgba.set([255, 255, 255, 255], i);
    }
    expect([...inkFromCanvas(rgba, 4, 2)]).toEqual([255, 0, 0, 0]);
  });

  it("counts half-covered blocks as half ink", () => {
    const rgba = new Uint8ClampedArray(2 * 2 * 4);
    rgba.set([255, 255, 255, 255], 0);
    rgba.set([255, 255, 255, 255], 4);
    expect([...inkFromCanvas(rgba, 2, 1)]).toEqual([128]);
  });
});
