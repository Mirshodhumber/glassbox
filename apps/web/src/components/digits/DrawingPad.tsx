"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";

import { inkFromCanvas } from "@/lib/pixels";

const SIZE = 280; // canvas pixels: ten per MNIST pixel
const GRID = 28;
const BRUSH = 22;

type Props = {
  /** Called with 784 ink levels (0 to 255) whenever a stroke ends. */
  onDraw: (pixels: number[]) => void;
  onClear: () => void;
  /** A 28x28 image to start from, e.g. a test digit; drawing continues on top of it. */
  start?: Uint8Array | null;
};

/** A square to draw a digit on with a mouse, finger or pen: white ink on black, like MNIST. */
export function DrawingPad({ onDraw, onClear, start }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(!start);
  const [shown, setShown] = useState(start);
  // A new starting image resets the hint during render, not in an effect.
  if (start !== shown) {
    setShown(start);
    setEmpty(!start);
  }

  const context = () => canvas.current?.getContext("2d", { willReadFrequently: true }) ?? null;

  function paintBlank() {
    const ctx = context();
    if (!ctx) return;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, SIZE, SIZE);
  }

  function clear() {
    paintBlank();
    setEmpty(true);
  }

  useEffect(() => {
    paintBlank();
    const ctx = context();
    if (!ctx || !start) return;
    const small = document.createElement("canvas");
    small.width = GRID;
    small.height = GRID;
    const smallCtx = small.getContext("2d");
    if (!smallCtx) return;
    const image = smallCtx.createImageData(GRID, GRID);
    start.forEach((v, i) => image.data.set([v, v, v, 255], i * 4));
    smallCtx.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(small, 0, 0, SIZE, SIZE);
    // paintBlank and context only touch the canvas ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * SIZE, y: ((event.clientY - rect.top) / rect.height) * SIZE };
  }

  function stroke(to: { x: number; y: number }) {
    const ctx = context();
    if (!ctx) return;
    const from = last.current ?? to;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = BRUSH;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    last.current = to;
  }

  function finish() {
    if (!last.current) return;
    last.current = null;
    const ctx = context();
    if (!ctx) return;
    onDraw([...inkFromCanvas(ctx.getImageData(0, 0, SIZE, SIZE).data, SIZE, GRID)]);
  }

  return (
    <div>
      <canvas
        ref={canvas}
        width={SIZE}
        height={SIZE}
        aria-label="Drawing pad: draw one digit, 0 to 9, with your mouse, finger or pen"
        className="aspect-square w-full max-w-[280px] cursor-crosshair touch-none rounded-xl ring-1 ring-white/15"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setEmpty(false);
          last.current = null;
          stroke(point(event));
        }}
        onPointerMove={(event) => {
          if (last.current) stroke(point(event));
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
      />
      <div className="mt-2 flex max-w-[280px] items-center justify-between text-xs text-zinc-500">
        <span>{empty ? "Draw a digit, big and centred." : "Lift to read it; keep drawing to change it."}</span>
        <button
          type="button"
          onClick={() => {
            clear();
            onClear();
          }}
          className="rounded-md px-2 py-1 text-zinc-300 ring-1 ring-white/10 hover:bg-white/5"
        >
          Clear
        </button>
      </div>
    </div>
  );
}
