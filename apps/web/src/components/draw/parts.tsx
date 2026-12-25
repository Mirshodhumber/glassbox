"use client";

import { useEffect, useRef } from "react";

import { PIXELS, SIDE, toInk } from "@/lib/pictures/engine";
import type { Prompt } from "@/lib/pictures/words";

/** Paper and ink, as RGB: the page's tile white and bottle-green ink. */
const PAPER = [243, 251, 247];
const INK = [13, 47, 40];
/** For differences: more ink is yellow, less ink is raspberry, as everywhere on the site. */
const MORE = [255, 194, 26];
const LESS = [200, 30, 99];

type Props = {
  /** -1 (paper) to 1 (ink) per pixel, or ink levels 0 to 255. */
  picture: ArrayLike<number>;
  label: string;
  /** Draw a difference instead: 0 is paper, positive is more ink, negative is less. */
  difference?: boolean;
  className?: string;
};

/** A 28x28 picture drawn pixel for pixel and scaled up without smoothing, so every square is one number. */
export function Picture({ picture, label, difference = false, className = "" }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const image = context.createImageData(SIDE, SIDE);
    const ink = picture instanceof Uint8Array ? picture : difference ? null : toInk(picture);
    for (let i = 0; i < PIXELS; i++) {
      let colour = PAPER;
      let amount = 0;
      if (difference) {
        const v = Math.max(-1, Math.min(1, picture[i]));
        colour = v >= 0 ? MORE : LESS;
        amount = Math.abs(v);
      } else {
        colour = INK;
        amount = (ink?.[i] ?? 0) / 255;
      }
      for (let c = 0; c < 3; c++) image.data[i * 4 + c] = Math.round(PAPER[c] + (colour[c] - PAPER[c]) * amount);
      image.data[i * 4 + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }, [picture, difference]);
  return <canvas ref={canvas} width={SIDE} height={SIDE} role="img" aria-label={label} className={`picture ${className}`} />;
}

/** A picture with a caption under it. */
export function Framed({ caption, ...props }: Props & { caption: string }) {
  return (
    <figure className="framed">
      <Picture {...props} />
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

/** The words you gave it, with the one word it knows marked and the rest greyed out. */
export function PromptTiles({ prompt, hidden = false }: { prompt: Prompt; hidden?: boolean }) {
  if (hidden) {
    return (
      <div className="tiles">
        <span className="w">
          <span className="word slot">?</span>
        </span>
      </div>
    );
  }
  if (!prompt.words.length) return <p className="note">No words at all.</p>;
  const first = prompt.words.findIndex((w) => w.word !== null);
  return (
    <div className="tiles">
      {prompt.words.map((w, i) => {
        const used = i === first;
        return (
          <span key={i} className="w">
            <span>
              <span className={`word ${used ? "now" : "unknown"}`}>{w.text}</span>
              <span className="under">{used ? "it knows this" : w.word !== null ? "only the first counts" : "means nothing to it"}</span>
            </span>
          </span>
        );
      })}
    </div>
  );
}
