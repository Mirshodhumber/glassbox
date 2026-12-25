import { OtherMachines } from "@/components/journey/OtherMachines";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";
import { Tour } from "@/components/tour/Tour";

export default function Home() {
  return (
    <>
      <Nav tagline />
      <main className="flex-1">
        <Tour />
        <section className="mx-auto max-w-[1240px] px-4 pt-10 sm:px-6">
          <h2 className="text-2xl sm:text-3xl">Three other machines</h2>
          <p className="mt-3 max-w-[58ch]">
            Guessing words isn&apos;t the only thing a machine can learn. One of these draws pictures, one reads them, and one learned from a table.
          </p>
          <div className="mt-6">
            <OtherMachines />
          </div>
        </section>
      </main>
      <Footer>
        <p>
          In the ten steps above, every number is worked out in your browser by the real model. Nothing is pre-recorded, except “How it learned”, which was
          saved while it was training.
        </p>
        <p>It learned from TinyStories (R. Eldan and Y. Li, 2023), shared under CDLA-Sharing-1.0.</p>
      </Footer>
    </>
  );
}
