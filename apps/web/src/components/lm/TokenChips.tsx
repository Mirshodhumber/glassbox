import type { TokenPiece } from "@glassbox/api-client";

/**
 * How a token's text is drawn: a leading space as a dot, so " upon" reads as "·upon". A token that is
 * one byte of a longer character (an emoji is four) has no text of its own; its id is the byte, so
 * it's drawn as that byte in hex.
 */
export function showToken(text: string, id?: number): string {
  if (text === "<|end|>") return "end of story";
  if (id !== undefined && id < 256 && text.includes("\uFFFD")) return `0x${id.toString(16).toUpperCase().padStart(2, "0")}`;
  return text.replace(/ /g, "·").replace(/\n/g, "↵");
}

type Props = {
  tokens: TokenPiece[];
  /** Index of the chip to highlight. */
  highlight?: number;
  /** Show each token's id under it. */
  ids?: boolean;
  tone?: "violet" | "zinc";
  onSelect?: (index: number) => void;
  label?: string;
};

/** One chip per token, in order: what the model actually reads. */
export function TokenChips({ tokens, highlight, ids = true, tone = "violet", onSelect, label = "Tokens" }: Props) {
  const base = tone === "violet" ? "bg-violet-500/10 text-violet-100 ring-violet-400/25" : "bg-white/5 text-zinc-300 ring-white/10";
  return (
    <ol aria-label={label} className="flex flex-wrap gap-1.5">
      {tokens.map((t, i) => {
        const active = i === highlight;
        const chip = (
          <>
            <span className="whitespace-pre font-mono text-sm">{showToken(t.text, t.id)}</span>
            {ids && <span className="block text-[10px] tabular-nums text-zinc-500">{t.id}</span>}
          </>
        );
        const cls = `rounded-md px-1.5 py-1 text-center ring-1 ${active ? "bg-amber-300/20 text-amber-50 ring-amber-300/60" : base}`;
        return (
          <li key={`${i}-${t.id}`}>
            {onSelect ? (
              <button type="button" onClick={() => onSelect(i)} aria-current={active ? "true" : undefined} className={`${cls} hover:ring-violet-300/60`}>
                {chip}
              </button>
            ) : (
              <span className={`block ${cls}`}>{chip}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
