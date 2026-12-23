import type { Metadata } from "next";
import { Suspense } from "react";

import { AskView } from "@/components/ask/AskView";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";

export const metadata: Metadata = { title: "Ask | Glassbox" };

export default function AskPage() {
  return (
    <div className="flex min-h-full flex-col">
      <Nav />
      <main className="flex-1">
        <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
          <h1 className="text-3xl sm:text-4xl">Ask, and watch the answer being made</h1>
          <p className="mt-3 max-w-[62ch]">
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
