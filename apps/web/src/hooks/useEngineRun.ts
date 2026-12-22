"use client";

import type { EngineRun } from "@glassbox/api-client";
import { useMutation } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { UNREACHABLE } from "@/lib/journeys";

export type EngineRequest = { text: string; max_new_tokens: number; temperature: number };

/** Ask the tiny transformer to continue a text, keeping every number of every token. */
export function useEngineRun() {
  return useMutation({
    mutationFn: async (body: EngineRequest): Promise<EngineRun> => {
      const { data, error } = await api
        .POST("/api/v1/predict/next-tokens", { body })
        .catch(() => ({ data: undefined, error: { detail: UNREACHABLE } }));
      if (!data) throw new Error((error as { detail?: string } | undefined)?.detail ?? "The engine couldn't run.");
      return data;
    },
  });
}
