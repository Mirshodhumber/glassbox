"use client";

import type { DigitPrediction } from "@glassbox/api-client";
import { useMutation } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { UNREACHABLE } from "@/lib/journeys";

/** Send 784 ink levels to the trained network and get back what every layer made of them. */
export function useDigitPrediction() {
  return useMutation({
    mutationFn: async (pixels: number[]): Promise<DigitPrediction> => {
      const { data, error } = await api
        .POST("/api/v1/predict/digits", { body: { pixels } })
        .catch(() => ({ data: undefined, error: { detail: UNREACHABLE } }));
      if (!data) throw new Error((error as { detail?: string } | undefined)?.detail ?? "The network couldn't read that drawing.");
      return data;
    },
  });
}
