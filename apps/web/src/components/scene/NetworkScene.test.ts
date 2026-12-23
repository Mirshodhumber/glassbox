import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { EXTENT, NETWORK_CAMERA } from "./network-view";
import { FOV } from "./stage";

/** This scene is drawn in a low, 16:9 frame. */
const ASPECT = 16 / 9;

function reach(angle: number): { x: number; y: number } {
  const target = new Vector3(...NETWORK_CAMERA.target);
  const offset = new Vector3(...NETWORK_CAMERA.position).sub(target).applyAxisAngle(new Vector3(0, 1, 0), angle);
  const camera = new PerspectiveCamera(FOV, ASPECT, 0.1, 100);
  camera.position.copy(target).add(offset);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  let [x, y] = [0, 0];
  for (const px of [EXTENT.left, EXTENT.right])
    for (const py of [EXTENT.bottom, EXTENT.top]) {
      const p = new Vector3(px, py, 0).project(camera);
      x = Math.max(x, Math.abs(p.x));
      y = Math.max(y, Math.abs(p.y));
    }
  return { x, y };
}

describe("the network scene's camera", () => {
  it("shows everything from the input to the score for 9 when the scene opens", () => {
    const { x, y } = reach(0);
    expect(x).toBeLessThan(0.95);
    expect(y).toBeLessThan(0.95);
  });

  it("keeps both ends in frame through a whole turn", () => {
    for (let degrees = 0; degrees < 360; degrees += 5) {
      const { x, y } = reach((degrees * Math.PI) / 180);
      expect(x, `sideways at ${degrees}°`).toBeLessThan(1);
      expect(y, `up and down at ${degrees}°`).toBeLessThan(1);
    }
  });
});
