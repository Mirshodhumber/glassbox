/**
 * Static from a seed, the same as `glassbox_api/journeys/pictures/random.py`, so "static number 42"
 * is the same picture on this page and in the tests. Mulberry32 gives evenly spread numbers; the
 * Box-Muller method turns each pair into two bell-curve ones.
 */
export class Static {
  private state: number;
  private spare: number | null = null;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** A number from 0 up to (not including) 1. */
  even(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** A number from the bell curve with average 0 and spread 1. */
  bell(): number {
    if (this.spare !== null) {
      const value = this.spare;
      this.spare = null;
      return value;
    }
    const radius = Math.sqrt(-2 * Math.log(1 - this.even()));
    const angle = 2 * Math.PI * this.even();
    this.spare = radius * Math.sin(angle);
    return radius * Math.cos(angle);
  }

  picture(pixels: number): Float64Array {
    const out = new Float64Array(pixels);
    for (let i = 0; i < pixels; i++) out[i] = this.bell();
    return out;
  }
}
