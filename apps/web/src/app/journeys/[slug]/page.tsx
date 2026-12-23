import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { JourneyOverview } from "@/components/journey/JourneyOverview";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";
import { JOURNEY_META, JOURNEYS } from "@/lib/journeys";

export function generateStaticParams() {
  return Object.keys(JOURNEYS).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: PageProps<"/journeys/[slug]">["params"] }): Promise<Metadata> {
  const { slug } = await params;
  const meta = JOURNEY_META[slug];
  return meta ? { title: `${meta.title} | Glassbox`, description: meta.blurb } : {};
}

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
