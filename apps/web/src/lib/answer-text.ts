/**
 * The few bits of Markdown an answer may use (paragraphs, lists, **bold**), turned into blocks to
 * render as elements. No HTML is ever built from the text.
 */

export type Block = { kind: "p"; text: string } | { kind: "ul" | "ol"; items: string[] };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;

export function answerBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  // A blank line ends a block, so each chunk between blank lines starts afresh.
  for (const chunk of text.split(/\n\s*\n/)) {
    let current: Block | null = null;
    for (const line of chunk.split("\n")) {
      if (!line.trim()) continue;
      const bullet = BULLET.exec(line);
      const numbered = bullet ? null : NUMBERED.exec(line);
      const item = (bullet ?? numbered)?.[1];
      if (item !== undefined) {
        const kind = bullet ? "ul" : "ol";
        if (current && current.kind === kind) {
          current.items.push(item);
        } else {
          current = { kind, items: [item] };
          blocks.push(current);
        }
      } else if (current && current.kind === "p") {
        current.text += `\n${line}`;
      } else {
        current = { kind: "p", text: line };
        blocks.push(current);
      }
    }
  }
  return blocks;
}

/**
 * Text split into plain and **bold** parts. While an answer is still being written (`open`), a
 * `**` whose closing pair hasn't arrived yet starts the bold part instead of showing as asterisks.
 */
export function inlineParts(text: string, open = false): { text: string; strong: boolean }[] {
  const parts: { text: string; strong: boolean }[] = [];
  let rest = text;
  for (;;) {
    const match = /\*\*(.+?)\*\*/.exec(rest);
    if (!match) break;
    if (match.index > 0) parts.push({ text: rest.slice(0, match.index), strong: false });
    parts.push({ text: match[1], strong: true });
    rest = rest.slice(match.index + match[0].length);
  }
  const unclosed = open ? rest.indexOf("**") : -1;
  if (unclosed !== -1) {
    if (unclosed > 0) parts.push({ text: rest.slice(0, unclosed), strong: false });
    const bold = rest.slice(unclosed + 2);
    if (bold) parts.push({ text: bold, strong: true });
    return parts;
  }
  if (rest) parts.push({ text: rest, strong: false });
  return parts;
}
