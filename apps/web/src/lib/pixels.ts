/** Greyscale images travel from the API as base64 bytes: one byte per pixel, 0 (paper) to 255 (ink). */
export function decodePixels(encoded: string): Uint8Array {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function encodePixels(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/**
 * Shrink a square drawing (white ink on black, RGBA) to a ``grid``×``grid`` image: each cell is the
 * average brightness of the block of canvas pixels it covers, the way a scanner would see it.
 */
export function inkFromCanvas(rgba: Uint8ClampedArray, size: number, grid: number): Uint8Array {
  const block = size / grid;
  const out = new Uint8Array(grid * grid);
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      let sum = 0;
      let count = 0;
      for (let y = Math.floor(gy * block); y < Math.floor((gy + 1) * block); y++) {
        for (let x = Math.floor(gx * block); x < Math.floor((gx + 1) * block); x++) {
          sum += rgba[(y * size + x) * 4];
          count++;
        }
      }
      out[gy * grid + gx] = Math.round(sum / Math.max(count, 1));
    }
  }
  return out;
}
