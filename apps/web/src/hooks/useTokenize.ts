"use client";

import type { TokenizeResult } from "@glassbox/api-client";
import { useMutation } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { UNREACHABLE } from "@/lib/journeys";

/** Split text into the model's tokens, with every merge each word went through. */
export function useTokenize() {
  return useMutation({
    mutationFn: async (text: string): Promise<TokenizeResult> => {
      const { data, error } = await api
        .POST("/api/v1/predict/tokens", { body: { text } })
        .catch(() => ({ data: undefined, error: { detail: UNREACHABLE } }));
      if (!data) throw new Error((error as { detail?: string } | undefined)?.detail ?? "Couldn't split that text.");
      return data;
    },
  });
}
