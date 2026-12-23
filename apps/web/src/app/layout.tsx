import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next, Besley } from "next/font/google";
import "./globals.css";

import { TAGLINE } from "@/lib/site";

import { Providers } from "./providers";

/** Drawn to be easy to read. */
const atkinson = Atkinson_Hyperlegible_Next({ variable: "--font-atkinson", subsets: ["latin"] });
const atkinsonMono = Atkinson_Hyperlegible_Mono({ variable: "--font-atkinson-mono", subsets: ["latin"], preload: false });
/** A schoolbook face, for headings and for the words the machine reads. */
const besley = Besley({ variable: "--font-besley", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://glassbox-ml.vercel.app"),
  title: `Glassbox: ${TAGLINE.charAt(0).toLowerCase()}${TAGLINE.slice(1)}`,
  description:
    "Guess the next word, then take the cover off a real language model and see how it guesses. Ten short steps, no maths needed, and it runs in your browser.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${atkinson.variable} ${atkinsonMono.variable} ${besley.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-ground text-base text-ink">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
