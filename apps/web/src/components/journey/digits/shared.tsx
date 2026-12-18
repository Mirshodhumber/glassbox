import type { DigitImage } from "@glassbox/api-client";
import type { ReactNode } from "react";

import { decodePixels } from "@/lib/pixels";

export type Decoded = { label: number; pixels: Uint8Array };

export const decode = (image: DigitImage): Decoded => ({ label: image.label, pixels: decodePixels(image.pixels) });

/** A framed area in the scene column for a station whose picture is 2D. */
export function Figure({ label, description, children }: { label: string; description: string; children: ReactNode }) {
  return (
    <figure className="rounded-2xl bg-zinc-900/60 p-4 ring-1 ring-white/10">
      <p className="px-1 pb-3 text-sm font-medium text-zinc-200">{label}</p>
      {children}
      <figcaption className="mt-3 px-1 text-xs leading-relaxed text-zinc-500">{description}</figcaption>
    </figure>
  );
}

/** Ten small bars, one per digit: counts or shares. */
export function DigitBars({ values, format, label, tone = "violet" }: { values: number[]; format: (v: number) => string; label: string; tone?: "violet" | "emerald" }) {
  const max = Math.max(...values, 1e-9);
  return (
    <ol aria-label={label} className="grid grid-cols-10 items-end gap-1.5">
      {values.map((v, digit) => (
        <li key={digit} className="flex flex-col items-center gap-1">
          <span className="text-[10px] tabular-nums text-zinc-500">{format(v)}</span>
          <span className="flex h-16 w-full items-end rounded-sm bg-white/[0.03]">
            <span aria-hidden className={`w-full rounded-sm ${tone === "violet" ? "bg-violet-400/80" : "bg-emerald-400/80"}`} style={{ height: `${(v / max) * 100}%` }} />
          </span>
          <span className="font-mono text-sm text-zinc-400">{digit}</span>
        </li>
      ))}
    </ol>
  );
}

/** A share as a percentage. Rounding never turns a doubt into certainty: below 1 is never "100%", above 0 never "0%". */
export function percent(p: number, digits = 1): string {
  const shown = (p * 100).toFixed(digits);
  const step = 10 ** -digits;
  if (p < 1 && Number(shown) >= 100) return `>${(100 - step).toFixed(digits)}%`;
  if (p > 0 && Number(shown) <= 0) return `<${step.toFixed(digits)}%`;
  return `${shown}%`;
}
export const count = (n: number) => n.toLocaleString("en-US");
