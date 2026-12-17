import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import "katex/dist/katex.min.css";

import { StationPage } from "@/components/journey/StationPage";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";
import { loadNarration } from "@/content/narration";
import { JOURNEY_META, JOURNEYS } from "@/lib/journeys";

type Params = PageProps<"/journeys/[slug]/[station]">["params"];

export function generateStaticParams() {
  return Object.entries(JOURNEYS).flatMap(([slug, stations]) => stations.map((station) => ({ slug, station })));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, station } = await params;
  const name = station.charAt(0).toUpperCase() + station.slice(1);
  const journey = JOURNEY_META[slug]?.title;
  return { title: journey ? `${name} · ${journey} — Glassbox` : "Glassbox" };
}

async function Station({ params }: { params: Params }) {
  const { slug, station } = await params;
  if (!JOURNEYS[slug]?.includes(station)) notFound();
  const Narration = await loadNarration(slug, station);
  return <StationPage slug={slug} station={station} narration={Narration ? <Narration /> : null} />;
}

export default function StationRoute({ params }: PageProps<"/journeys/[slug]/[station]">) {
  return (
    <div className="flex min-h-full flex-col">
      <Nav />
      <main className="flex-1">
        <Suspense fallback={null}>
          <Station params={params} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
