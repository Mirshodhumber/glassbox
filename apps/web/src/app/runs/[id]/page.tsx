import type { Metadata } from "next";
import { Suspense } from "react";

import { RunView } from "@/components/flow/RunView";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";

export const metadata: Metadata = { title: "Run | Glassbox" };

async function RunRoute({ params }: { params: PageProps<"/runs/[id]">["params"] }) {
  const { id } = await params;
  return <RunView runId={id} />;
}

export default function RunPage({ params }: PageProps<"/runs/[id]">) {
  return (
    <div className="flex min-h-full flex-col">
      <Nav />
      <main className="flex-1">
        <div className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6">
          <Suspense fallback={null}>
            <RunRoute params={params} />
          </Suspense>
        </div>
      </main>
      <Footer />
    </div>
  );
}
