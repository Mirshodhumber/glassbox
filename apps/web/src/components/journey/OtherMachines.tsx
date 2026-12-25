import Link from "next/link";

import { JOURNEY_META, MACHINES, PICTURE_MACHINE } from "@/lib/journeys";

const ENTRIES = [PICTURE_MACHINE, ...MACHINES.map((slug) => ({ href: `/journeys/${slug}`, ...JOURNEY_META[slug] }))];

/** The machines that aren't the language model: what each one does, in one line. */
export function OtherMachines() {
  return (
    <ul className="border-t-4 border-edge">
      {ENTRIES.map((m) => (
        <li key={m.href} className="border-b-4 border-edge">
          <Link href={m.href} className="group grid gap-x-10 gap-y-1 py-5 hover:bg-pane sm:grid-cols-[4fr_9fr] sm:px-4">
            <span className="font-serif text-xl font-bold group-hover:underline sm:text-2xl">{m.title}</span>
            <span className="max-w-[58ch]">{m.blurb}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
