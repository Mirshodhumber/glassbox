import Link from "next/link";

import { JOURNEY_META, MACHINES } from "@/lib/journeys";

/** The machines that aren't the language model: what each one does, in one line. */
export function OtherMachines() {
  return (
    <ul className="border-t-4 border-edge">
      {MACHINES.map((slug) => (
        <li key={slug} className="border-b-4 border-edge">
          <Link href={`/journeys/${slug}`} className="group grid gap-x-10 gap-y-1 py-5 hover:bg-pane sm:grid-cols-[4fr_9fr] sm:px-4">
            <span className="font-serif text-xl font-bold group-hover:underline sm:text-2xl">{JOURNEY_META[slug].title}</span>
            <span className="max-w-[58ch]">{JOURNEY_META[slug].blurb}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
