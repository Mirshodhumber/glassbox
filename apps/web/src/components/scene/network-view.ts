/** How far the network scene reaches: the input's left edge to the score for 9, labels to tallest bar. */
export const EXTENT = { left: -3.8, right: 3.8, bottom: 0.1, top: 2.35 };

type Vec3 = [number, number, number];

/** Far enough back that both ends stay in a 16:9 frame while the scene turns. */
export const NETWORK_CAMERA: { position: Vec3; target: Vec3 } = {
  position: [1.52, 2.39, 7.86],
  target: [0, 1.15, -0.3],
};
