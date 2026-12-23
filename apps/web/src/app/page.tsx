import Link from "next/link";

import { JourneyCards } from "@/components/journey/JourneyCards";
import { LiveRun } from "@/components/run/LiveRun";
import { Footer } from "@/components/site/Footer";
import { Nav } from "@/components/site/Nav";

const STEPS = [
  {
    title: "Data",
    type: "data",
    text: "20,640 California neighbourhoods from the 1990 census are cleaned, turned into seven features and split 80/20 into training and test sets.",
  },
  {
    title: "Training",
    type: "train",
    text: "Gradient descent nudges seven weights a little each epoch to shrink the error. Every epoch's loss is stored; ten are recorded as their own steps.",
  },
  {
    title: "Evaluation & prediction",
    type: "predict",
    text: "The model is scored on neighbourhoods it never saw, against just guessing the average, then prices an example — showing what each feature contributed.",
  },
] as const;

const STACK = [
  ["Frontend", "Next.js 16 · React 19 · TypeScript · Tailwind CSS"],
  ["Backend", "FastAPI · Pydantic v2 · NumPy · Server-Sent Events"],
  ["Data", "SQLAlchemy 2 · Alembic · tested on SQLite and Postgres"],
  ["Contract", "OpenAPI → generated TypeScript client, checked in CI"],
  ["Quality", "pytest · Vitest · ruff · mypy (strict) · GitHub Actions"],
];

export default function Home() {
  return (
    <div id="top" className="flex min-h-full flex-col">
      <Nav />
      <main className="flex-1">
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 mx-auto h-96 max-w-3xl rounded-full bg-violet-600/20 blur-3xl" />
          <div className="relative mx-auto max-w-6xl px-6 pb-16 pt-24 sm:pt-32">
            <p className="text-sm font-medium text-violet-300">The opposite of a black box</p>
            <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-zinc-50 sm:text-6xl">
              Watch machine learning happen, step by step.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-zinc-400">
              Glassbox records every step of a real model — loading data, training, evaluating, predicting — and
              streams it to your screen as it runs. Nothing here is a pre-made animation.
            </p>
            <div className="mt-10 flex flex-wrap gap-4">
              <a href="#live" className="rounded-xl bg-violet-500 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-400">
                Train a model live ↓
              </a>
              <Link
                href="/journeys"
                className="rounded-xl px-5 py-3 text-sm font-semibold text-zinc-200 ring-1 ring-white/15 hover:bg-white/5"
              >
                Walk through a journey →
              </Link>
            </div>
          </div>
        </section>

        <section id="journeys" className="mx-auto max-w-6xl scroll-mt-20 px-6 pt-4">
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">Three journeys, three kinds of data</h2>
          <p className="mt-2 max-w-2xl text-zinc-400">
            Start with a table of census numbers, then images, then a language model writing a story. Same idea every time: real data, a real model, every step opened up.
          </p>
          <div className="mt-8">
            <JourneyCards />
          </div>
        </section>

        <section id="live" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-12">
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">Predict house prices — live</h2>
          <p className="mt-2 max-w-2xl text-zinc-400">
            Press train. The API trains a linear regression on real census data and sends each step the moment it starts
            and ends. Click any step to open it up.
          </p>
          <div className="mt-8">
            <LiveRun />
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-16">
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">What you&apos;re seeing</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <article key={step.title} className="rounded-2xl bg-zinc-900/60 p-6 ring-1 ring-white/10">
                <p className="font-mono text-xs text-zinc-500">0{i + 1} · {step.type}</p>
                <h3 className="mt-2 font-medium text-zinc-100">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{step.text}</p>
              </article>
            ))}
          </div>

          <h2 className="mt-20 text-2xl font-semibold tracking-tight text-zinc-50">How it&apos;s built</h2>
          <p className="mt-2 max-w-2xl text-zinc-400">
            One idea holds it together: <span className="text-zinc-200">everything is a trace</span>. Each run is a tree
            of timed steps with their inputs, outputs and measurements — the same model real observability tools use.
            The page you&apos;re looking at only ever draws real traces.
          </p>
          <dl className="mt-8 grid gap-4 sm:grid-cols-2">
            {STACK.map(([label, value]) => (
              <div key={label} className="rounded-xl bg-white/[0.03] px-5 py-4 ring-1 ring-white/5">
                <dt className="text-xs uppercase tracking-wider text-zinc-500">{label}</dt>
                <dd className="mt-1 text-sm text-zinc-200">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <Footer />
    </div>
  );
}
