import { Fragment } from "react";

import { answerBlocks, inlineParts } from "@/lib/answer-text";

function Inline({ text, open = false }: { text: string; open?: boolean }) {
  return (
    <>
      {inlineParts(text, open).map((part, i) => (part.strong ? <strong key={i}>{part.text}</strong> : <Fragment key={i}>{part.text}</Fragment>))}
    </>
  );
}

/** An answer's text: paragraphs, lists and bold, nothing else. A cursor blinks while it is written. */
export function AnswerText({ text, writing = false }: { text: string; writing?: boolean }) {
  const blocks = answerBlocks(text);
  const cursor = writing ? <span aria-hidden className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse rounded-sm bg-violet-300" /> : null;
  return (
    <div className="space-y-3 text-sm leading-relaxed text-zinc-300 [&_strong]:font-semibold [&_strong]:text-zinc-100">
      {blocks.map((block, i) => {
        const last = i === blocks.length - 1;
        if (block.kind === "p") {
          return (
            <p key={i} className="whitespace-pre-line">
              <Inline text={block.text} open={writing && last} />
              {last && cursor}
            </p>
          );
        }
        const List = block.kind === "ul" ? "ul" : "ol";
        return (
          <List key={i} className={`space-y-1 pl-5 ${block.kind === "ul" ? "list-disc" : "list-decimal"} marker:text-zinc-500`}>
            {block.items.map((item, j) => (
              <li key={j}>
                <Inline text={item} open={writing && last && j === block.items.length - 1} />
                {last && j === block.items.length - 1 && cursor}
              </li>
            ))}
          </List>
        );
      })}
      {blocks.length === 0 && cursor}
    </div>
  );
}
