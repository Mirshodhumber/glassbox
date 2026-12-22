import type { Metadata } from "next";

import { JourneyCards } from "@/components/journey/JourneyCards";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";

export const metadata: Metadata = {
  title: "Journeys — Glassbox",
  description: "Follow a real model from raw data to a prediction, one station at a time: tables, then images.",
};

export default function JourneysPage() {
  return (
    <div className="flex min-h-full flex-col">
      <Nav />
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-6 py-14">
          <p className="text-sm font-medium text-violet-300">Journeys</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight text-zinc-50">Pick a model and follow it.</h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-zinc-400">
            Each journey trains a real model on real data and stops at every step: the data, how it is prepared, how the model learns, how it is graded, and
            what it predicts. Every number on the way comes from the run itself.
          </p>
          <div className="mt-10">
            <JourneyCards />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
