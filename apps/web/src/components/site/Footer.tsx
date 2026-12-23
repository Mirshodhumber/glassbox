import type { ReactNode } from "react";

import { GITHUB_URL } from "@/lib/site";

/** `children` says where this page's numbers and data come from. */
export function Footer({ children }: { children?: ReactNode }) {
  return (
    <footer className="mx-auto w-full max-w-[1240px] space-y-3 px-4 pb-10 pt-8 text-sm text-soft sm:px-6 [&_a]:underline [&_p]:max-w-[80ch]">
      {children}
      <p>
        Everything here is open: <a href={GITHUB_URL}>read the code on GitHub</a>.
      </p>
    </footer>
  );
}
