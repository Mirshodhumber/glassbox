/** Small, dependency-free helpers for the SVG charts. Pure functions, so they are unit-tested. */

export type Histogram = { edges: number[]; counts: number[] };
export type Bar = { x: number; y: number; width: number; height: number; count: number; from: number; to: number };

/** A function mapping ``domain`` linearly onto ``range`` (ranges may run backwards, as SVG y does). */
export function linearScale([d0, d1]: [number, number], [r0, r1]: [number, number]): (value: number) => number {
  if (d0 === d1) return () => (r0 + r1) / 2;
  return (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

export function extent(values: number[]): [number, number] {
  if (values.length === 0) return [0, 1];
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [min, max];
}

/** One bar per histogram bin, scaled so the tallest bar fills ``height``. */
export function histogramBars({ edges, counts }: Histogram, width: number, height: number): Bar[] {
  const tallest = Math.max(...counts, 1);
  const barWidth = width / Math.max(counts.length, 1);
  return counts.map((count, i) => {
    const h = (count / tallest) * height;
    return { x: i * barWidth, y: height - h, width: barWidth, height: h, count, from: edges[i], to: edges[i + 1] };
  });
}

export function ticks([min, max]: [number, number], count: number): number[] {
  if (count < 2) return [min];
  return Array.from({ length: count }, (_, i) => min + ((max - min) * i) / (count - 1));
}

/** Hue (degrees), saturation and lightness (0–1), for dark glass: dim green for cheap, brighter as it costs more. */
export function priceHsl(value: number, min: number, max: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, max === min ? 0.5 : (value - min) / (max - min)));
  return [162, 0.45, 0.32 + t * 0.6];
}

/** {@link priceHsl} as a CSS colour, for SVG charts. */
export function priceColor(value: number, min: number, max: number): string {
  const [hue, saturation, lightness] = priceHsl(value, min, max);
  return `hsl(${hue} ${saturation * 100}% ${(lightness * 100).toFixed(0)}%)`;
}
