"use client";

import { useEffect, useRef, useState } from "react";

/** Below this the tiles take more than one row on most sentences, and lines between rows would only tangle. */
const NARROW = 861;

type Spots = { x: number[]; y: number } | null;

/**
 * Lines from the last word back to the others, thicker where it takes more. Drawn only while the
 * sentence fits on one row; the bars under the words say the same thing at any size.
 */
export function Arcs({ looks }: { looks: readonly number[] }) {
  const svg = useRef<SVGSVGElement>(null);
  const [spots, setSpots] = useState<Spots>(null);

  useEffect(() => {
    const belt = svg.current?.parentElement;
    const tiles = belt?.querySelector(".tiles");
    if (!belt || !tiles) return;
    const measure = () => {
      const boxes = [...tiles.querySelectorAll("[data-place]")].map((tile) => tile.getBoundingClientRect());
      const origin = belt.getBoundingClientRect();
      const oneRow = window.innerWidth >= NARROW && boxes.every((b) => Math.abs(b.top - boxes[0].top) < 1);
      belt.classList.toggle("one-row", oneRow);
      const top = tiles.querySelector(".word")!.getBoundingClientRect().top;
      setSpots(oneRow ? { x: boxes.map((b) => b.left + b.width / 2 - origin.left), y: top - origin.top - 7 } : null);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(tiles);
    for (const word of tiles.querySelectorAll(".word")) observer.observe(word);
    return () => {
      observer.disconnect();
      belt.classList.remove("one-row");
    };
  }, [looks.length]);

  const end = spots?.x[looks.length - 1] ?? 0;
  return (
    <svg ref={svg} aria-hidden>
      {spots &&
        looks.slice(0, -1).map((share, i) => {
          const from = spots.x[i];
          const high = spots.y - 20 - (end - from) * 0.19;
          return share < 0.01 ? null : (
            <path key={i} d={`M${end} ${spots.y}C${end} ${high},${from} ${high},${from} ${spots.y}`} strokeWidth={1.5 + share * 26} />
          );
        })}
    </svg>
  );
}
