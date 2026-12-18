"use client";

import { useEffect, useRef } from "react";

/** Ink colours, as RGB: full-strength pixels take the tone, empty ones the page's near-black. */
const TONES = {
  ink: [244, 244, 245],
  violet: [196, 181, 253],
  cyan: [103, 232, 249],
  emerald: [110, 231, 183],
} as const;
const PAPER = [9, 9, 11];

export type PixelTone = keyof typeof TONES;

type Props = {
  /** One byte per pixel, row by row: 0 is paper, 255 is full ink. */
  pixels: Uint8Array;
  /** Pixels per side: 28 for a digit, 26 for a feature map, 13 after pooling. */
  size: number;
  /** What the image shows, for screen readers. */
  label: string;
  tone?: PixelTone;
  className?: string;
};

/**
 * A small greyscale image drawn pixel for pixel and scaled up without smoothing, so every square
 * is one number the network reads.
 */
export function PixelGrid({ pixels, size, label, tone = "ink", className = "" }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const image = context.createImageData(size, size);
    const [r, g, b] = TONES[tone];
    for (let i = 0; i < size * size; i++) {
      const v = (pixels[i] ?? 0) / 255;
      image.data[i * 4] = Math.round(PAPER[0] + (r - PAPER[0]) * v);
      image.data[i * 4 + 1] = Math.round(PAPER[1] + (g - PAPER[1]) * v);
      image.data[i * 4 + 2] = Math.round(PAPER[2] + (b - PAPER[2]) * v);
      image.data[i * 4 + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }, [pixels, size, tone]);

  return (
    <canvas
      ref={canvas}
      width={size}
      height={size}
      role="img"
      aria-label={label}
      className={`aspect-square rounded-sm ring-1 ring-white/10 [image-rendering:pixelated] ${className}`}
    />
  );
}
