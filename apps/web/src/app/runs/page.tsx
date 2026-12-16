import type { Metadata } from "next";

import { RunsList } from "@/components/flow/RunsList";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";

export const metadata: Metadata = { title: "Runs — Glassbox" };

export default function RunsPage() {
  return (
    <div className="flex min-h-full flex-col">
      <Nav />
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <p className="text-sm text-violet-300">Flow viewer</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-50">Every run, step by step</h1>
          <p className="mt-3 max-w-2xl leading-relaxed text-zinc-400">
            Each time Glassbox trains a model it records a trace: every step, when it ran, what went in, what came out and
            what it measured. Open a run to replay it, or watch one that is going right now.
          </p>
          <div className="mt-8">
            <RunsList />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
