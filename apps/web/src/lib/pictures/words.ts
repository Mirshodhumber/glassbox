import { NO_WORD, WORDS } from "./engine";

export type PromptWord = { text: string; word: number | null };
export type Prompt = { words: PromptWord[]; word: number; known: number };

/** The number a piece of text names, if it's one of the ten words this machine knows (or a digit). */
export function wordOf(text: string): number | null {
  const lower = text.toLowerCase();
  if (/^\d$/.test(lower)) return Number(lower);
  const at = (WORDS as readonly string[]).indexOf(lower);
  return at === -1 ? null : at;
}

/** What the machine takes from a prompt: the first word it knows. Everything else means nothing to it. */
export function readPrompt(text: string): Prompt {
  const words = (text.match(/[A-Za-z]+|\d/g) ?? []).slice(0, 12).map((t) => ({ text: t, word: wordOf(t) }));
  const first = words.find((w) => w.word !== null);
  return { words, word: first?.word ?? NO_WORD, known: words.filter((w) => w.word !== null).length };
}
