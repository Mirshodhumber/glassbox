import type { Metadata } from "next";
import { Suspense } from "react";

import { AskView } from "@/components/ask/AskView";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";

export const metadata: Metadata = { title: "Ask Glassbox — Glassbox" };

export default function AskPage() {
  return (
    <div className="flex min-h-full flex-col">
      <Nav />
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <p className="text-sm text-violet-300">Ask Glassbox</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-50">Ask, and watch the answer being made</h1>
          <p className="mt-3 max-w-2xl leading-relaxed text-zinc-400">
            An AI assistant that knows this journey. While it answers, every step it takes appears beside the chat: what it looked up, each
            call to Claude, and each tool it ran on the real model.
          </p>
          <div className="mt-8">
            <Suspense fallback={null}>
              <AskView />
            </Suspense>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
