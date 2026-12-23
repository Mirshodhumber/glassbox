import type { Metadata } from "next";

import { RunsList } from "@/components/flow/RunsList";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";

export const metadata: Metadata = { title: "Runs | Glassbox" };

export default function RunsPage() {
  return (
    <div className="flex min-h-full flex-col">
      <Nav />
      <main className="flex-1">
        <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
          <h1 className="text-3xl sm:text-4xl">Every run, step by step</h1>
          <p className="mt-3 max-w-[62ch]">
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
