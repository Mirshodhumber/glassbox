"use client";

import { useQuery } from "@tanstack/react-query";

import { Engine, type ModelFile } from "@/lib/mini/engine";

async function load(): Promise<Engine> {
  const response = await fetch("/model/mini.json");
  if (!response.ok) throw new Error(`The model file answered ${response.status}.`);
  return new Engine((await response.json()) as ModelFile);
}

/** The model, loaded once and kept while the site is open. */
export const useMini = () => useQuery({ queryKey: ["mini"], queryFn: load, gcTime: Infinity, structuralSharing: false });
