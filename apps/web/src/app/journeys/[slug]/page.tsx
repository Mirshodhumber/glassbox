import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { JourneyOverview } from "@/components/journey/JourneyOverview";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";
import { JOURNEYS } from "@/lib/journeys";

export function generateStaticParams() {
  return Object.keys(JOURNEYS).map((slug) => ({ slug }));
}

export const metadata: Metadata = {
  title: "Predict house prices — Glassbox",
  description: "Follow one model from raw census data to an explained prediction, station by station.",
};

async function Journey({ params }: { params: PageProps<"/journeys/[slug]">["params"] }) {
  const { slug } = await params;
  if (!(slug in JOURNEYS)) notFound();
  return <JourneyOverview slug={slug} />;
}

export default function JourneyPage({ params }: PageProps<"/journeys/[slug]">) {
  return (
    <div className="flex min-h-full flex-col">
      <Nav />
      <main className="flex-1">
        <Suspense fallback={null}>
          <Journey params={params} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
