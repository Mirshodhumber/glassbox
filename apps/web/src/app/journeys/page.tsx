import type { Metadata } from "next";

import { OtherMachines } from "@/components/journey/OtherMachines";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";

export const metadata: Metadata = {
  title: "Other machines | Glassbox",
  description:
    "Three more machines you can see inside: one draws from a word, one reads handwriting, one guesses house prices. Real data, one step at a time.",
};

export default function JourneysPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-10 sm:px-6">
        <h1 className="text-4xl sm:text-5xl">Other machines</h1>
        <p className="mt-4 max-w-[58ch]">
          Not every machine works with words. The first draws a picture out of static. The other two learned from pictures and from a table, and each
          opens up in six steps: what it learned from, how it learned, how often it&apos;s wrong, and then your turn to try it.
        </p>
        <div className="mt-8">
          <OtherMachines />
        </div>
      </main>
      <Footer />
    </>
  );
}
