/** What each part of the engine does, in plain words and as a formula (KaTeX). Keyed by the part's kind. */
export type PartKind = "embed" | "norm" | "attention" | "add_attention" | "feed_forward" | "add_feed_forward" | "scores" | "pick";

export const PARTS: Record<PartKind, { plain: string; formula: string }> = {
  embed: {
    plain:
      "Look up the token's row of 64 numbers, then add the row for its position. Now the numbers say both what the token is and where it sits.",
    formula: String.raw`x = E_{\text{token}} + P_{\text{position}}`,
  },
  norm: {
    plain:
      "Shift and scale the 64 numbers so they average 0 and spread evenly, then apply 64 learned gains and shifts. It keeps the numbers in a range the next part handles well.",
    formula: String.raw`y = g \odot \frac{x - \mu}{\sigma} + b`,
  },
  attention: {
    plain:
      "Each of 4 heads turns the token into a question (a query) and compares it with every earlier token's key. Tokens that match well lend more of their value. This is how a token reads the words before it.",
    formula: String.raw`w = \operatorname{softmax}\!\Big(\frac{q \cdot k}{\sqrt{16}}\Big), \quad \text{out} = \Big(\sum_i w_i\, v_i\Big) W_O`,
  },
  add_attention: {
    plain:
      "Add what attention found to the token's numbers. Nothing is overwritten: the update rides on top. This running total is the residual stream.",
    formula: String.raw`x \leftarrow x + \text{attention}(x)`,
  },
  feed_forward: {
    plain:
      "Spread the 64 numbers out to 256 neurons, let GELU quiet the negative ones, and fold the result back to 64. This is where the model works on what attention gathered.",
    formula: String.raw`\text{out} = \operatorname{GELU}(x\,W_1)\,W_2`,
  },
  add_feed_forward: {
    plain: "Add the feed-forward's update to the stream, ready for the next layer.",
    formula: String.raw`x \leftarrow x + \text{feed-forward}(x)`,
  },
  scores: {
    plain:
      "Compare the final 64 numbers with each of the 1,024 tokens' rows in the token table. The closer the match, the higher that token's score.",
    formula: String.raw`\text{score}_t = x \cdot E_t`,
  },
  pick: {
    plain:
      "Turn the scores into probabilities (softmax, after dividing by the temperature), then draw a random number to choose one. At temperature 0 it always takes the top.",
    formula: String.raw`p_t = \frac{e^{\,\text{score}_t / T}}{\sum_j e^{\,\text{score}_j / T}}`,
  },
};

export function kindOf(key: string): PartKind {
  const name = key.split(".").at(-1) ?? key;
  if (name.startsWith("norm") || name === "final_norm") return "norm";
  if (name === "add1") return "add_attention";
  if (name === "add2") return "add_feed_forward";
  return name as PartKind;
}

export type Group = "in" | "layer 1" | "layer 2" | "out";

export function groupOf(key: string): Group {
  if (key === "embed") return "in";
  if (key.startsWith("l1.")) return "layer 1";
  if (key.startsWith("l2.")) return "layer 2";
  return "out";
}

const LABELS: Record<PartKind, string> = {
  embed: "embed",
  norm: "normalise",
  attention: "attention",
  add_attention: "add",
  feed_forward: "feed-forward",
  add_feed_forward: "add",
  scores: "score 1,024",
  pick: "pick one",
};

/** A short name for the part's box in the machine, where its column already says which layer. */
export const machineLabel = (key: string) => LABELS[kindOf(key)];

/** Parts whose vector is the residual stream itself, the running total each token carries. */
export const isStream = (key: string) => key === "embed" || key.endsWith(".add1") || key.endsWith(".add2");
