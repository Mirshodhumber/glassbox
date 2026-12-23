import type { MDXComponents } from "mdx/types";
import type { ComponentPropsWithoutRef } from "react";

import { GoDeeper } from "@/components/journey/GoDeeper";
import { LookFor } from "@/components/journey/LookFor";
import { sourceUrl } from "@/lib/site";

type Caption = ComponentPropsWithoutRef<"figcaption"> & { "data-rehype-pretty-code-title"?: string };

/** A code block's title is the file it quotes, so it links to that file on GitHub. */
function Figcaption({ children, ...props }: Caption) {
  if (props["data-rehype-pretty-code-title"] === undefined || typeof children !== "string") {
    return <figcaption {...props}>{children}</figcaption>;
  }
  return (
    <figcaption {...props}>
      <a href={sourceUrl(children)} target="_blank" rel="noreferrer" className="hover:underline">
        {children}
        <span className="sr-only">(opens the file on GitHub)</span>
      </a>
    </figcaption>
  );
}

const components: MDXComponents = {
  GoDeeper,
  LookFor,
  p: (props) => <p className="mt-4 leading-relaxed text-ink first:mt-0" {...props} />,
  strong: (props) => <strong className="font-semibold text-ink" {...props} />,
  em: (props) => <em className="text-ink" {...props} />,
  ul: (props) => <ul className="mt-4 list-disc space-y-1.5 pl-5 text-ink marker:text-edge" {...props} />,
  ol: (props) => <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-ink marker:text-edge" {...props} />,
  h3: (props) => <h3 className="mt-6 text-lg" {...props} />,
  a: (props) => <a className="underline" {...props} />,
  figcaption: Figcaption,
};

export function useMDXComponents(): MDXComponents {
  return components;
}
