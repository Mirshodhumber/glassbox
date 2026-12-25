import type { Metadata } from "next";
import Link from "next/link";

import { LiveRun } from "@/components/run/LiveRun";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";
import { GITHUB_URL, sourceUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "For engineers | Glassbox",
  description: "How Glassbox is built: models written in NumPy, every run recorded step by step, and the language model running in the browser.",
};

const STACK = [
  ["Models", "Written from scratch in NumPy, with no machine learning library"],
  ["Website", "Next.js 16, React 19, TypeScript, Tailwind CSS, React Three Fiber"],
  ["Server", "FastAPI, Pydantic v2, live updates over server-sent events"],
  ["Data", "SQLAlchemy 2 and Alembic, tested on SQLite and Postgres"],
  ["Contract", "The TypeScript client is generated from the API and checked on every push"],
  ["Checks", "pytest, Vitest, ruff, strict mypy, GitHub Actions"],
];

export default function EngineersPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-[1240px] flex-1 space-y-14 px-4 py-10 sm:px-6">
        <header>
          <h1 className="text-4xl sm:text-5xl">For engineers</h1>
          <p className="mt-4 max-w-[62ch]">
            The tour on the home page runs a real transformer in your browser. It has 168,576 weights, was trained in NumPy, and was then ported to a small
            TypeScript engine. The tests hold the two together: the same tokens, and probabilities within 0.001 of each other.
          </p>
          <ul className="mt-5 space-y-2 [&_a]:underline">
            <li>
              <Link href="/journeys/language-model">The same model in full detail</Link>: its data, its tokenizer, its training, and every matrix in one step
            </li>
            <li>
              <a href={sourceUrl("apps/web/src/lib/mini/engine.ts")}>The browser engine</a> and{" "}
              <a href={sourceUrl("apps/api/src/glassbox_api/journeys/language_model/model.py")}>the NumPy original</a>
            </li>
            <li>
              <Link href="/draw">The picture machine</Link> runs the same way: one 734,992-weight network trained twice in NumPy, with the 2020 diffusion
              recipe and with flow matching. <a href={sourceUrl("apps/web/src/lib/pictures/engine.ts")}>Its browser engine</a> matches{" "}
              <a href={sourceUrl("apps/api/src/glassbox_api/journeys/pictures/recipes.py")}>the Python recipes</a> to 0.0001 per pixel
            </li>
            <li>
              <a href={GITHUB_URL}>The whole project on GitHub</a>, with its design notes and decision records
            </li>
          </ul>
        </header>

        <section id="live" className="scroll-mt-6">
          <h2 className="text-2xl sm:text-3xl">Train a model and watch each step arrive</h2>
          <p className="mb-6 mt-3 max-w-[62ch]">
            Press the button and the server trains a house price model from nothing. Every step is recorded as it happens, with what went in, what came out
            and how long it took. <Link href="/runs" className="underline">See earlier runs</Link>.
          </p>
          <LiveRun />
        </section>

        <section>
          <h2 className="text-2xl sm:text-3xl">How it&apos;s built</h2>
          <p className="mt-3 max-w-[62ch]">
            One idea holds the server side together: everything is a trace. A run is a tree of timed steps, saved to the database and streamed to the page.
            The page only draws traces, so it can&apos;t show a step that didn&apos;t happen.
          </p>
          <dl className="mt-6 border-t-4 border-edge">
            {STACK.map(([label, value]) => (
              <div key={label} className="grid gap-x-10 border-b-2 border-edge py-3 last:border-b-4 sm:grid-cols-[4fr_9fr] sm:px-4">
                <dt className="font-semibold">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <Footer />
    </>
  );
}
