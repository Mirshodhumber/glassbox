"use client";

import { useQuery } from "@tanstack/react-query";

import { Painter, type PictureFile, type Recipe } from "@/lib/pictures/engine";

async function load(recipe: Recipe): Promise<Painter> {
  const response = await fetch(`/model/picture-${recipe}.json`);
  if (!response.ok) throw new Error(`The model file answered ${response.status}.`);
  return new Painter((await response.json()) as PictureFile);
}

/** One of the two picture models, loaded once and kept while the site is open. The 2020 one waits until it's needed. */
export const usePainter = (recipe: Recipe, enabled = true) =>
  useQuery({ queryKey: ["picture", recipe], queryFn: () => load(recipe), gcTime: Infinity, structuralSharing: false, enabled });
