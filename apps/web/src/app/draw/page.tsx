import type { Metadata } from "next";

import { PictureTour } from "@/components/draw/PictureTour";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";

export const metadata: Metadata = {
  title: "It draws from a word | Glassbox",
  description:
    "Watch a real picture machine clean a handwritten number out of static, steered by your words, and see why newer machines need fewer steps. Nine short steps, in your browser.",
};

export default function DrawPage() {
  return (
    <>
      <Nav />
      <main className="flex-1">
        <PictureTour />
      </main>
      <Footer>
        <p>
          In these nine steps, every picture is drawn in your browser by the real machines. Nothing is pre-recorded, except the drawings in “How it learned”
          and the counts of drawings that come out, which were worked out in Python.
        </p>
        <p>It learned from a sample of MNIST (Y. LeCun, C. Cortes and C. J. C. Burges), shared under CC BY-SA 3.0.</p>
      </Footer>
    </>
  );
}
