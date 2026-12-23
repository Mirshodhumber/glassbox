import type { Run, Span, TrainCheckpoint } from "@glassbox/api-client";

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** The finished training checkpoints of a digits run, in order: what the live chart and filters draw. */
export function checkpointsFromSpans(spans: Span[]): TrainCheckpoint[] {
  const train = new Set(spans.filter((s) => s.parent_id === null && s.name === "train").map((s) => s.id));
  return spans
    .filter((s) => s.parent_id !== null && train.has(s.parent_id) && s.status === "ok")
    .flatMap((s) => {
      const a = s.attributes;
      if (!isNumber(a.step) || !isNumber(a.epoch) || !isNumber(a.train_loss) || !isNumber(a.val_loss) || !isNumber(a.accuracy)) {
        return [];
      }
      const filters = Array.isArray(a.filters) ? (a.filters as number[][]) : [];
      return [{ step: a.step, epoch: a.epoch, train_loss: a.train_loss, test_loss: a.val_loss, accuracy: a.accuracy, filters }];
    })
    .sort((x, y) => x.step - y.step);
}

export type Outcome = { tone: "ok" | "warn" | "error"; text: string };

/** How a digits run ended, in one sentence; null while it is still going. */
export function digitRunOutcome(run: Run | null): Outcome | null {
  if (!run || run.status === "running") return null;
  if (run.status === "error") return { tone: "error", text: run.error ?? "The run failed." };
  const result = run.result ?? {};
  if (result.diverged === true) {
    return { tone: "error", text: "Stopped: the steps overshot, so it got more wrong with every round." };
  }
  const accuracy = isNumber(result.accuracy) ? `${(result.accuracy * 100).toFixed(1)}%` : "?";
  if (result.stuck === true) {
    return {
      tone: "warn",
      text: `Stuck at guessing (${accuracy}): one step was so big that every pattern switched off, and they can never come back.`,
    };
  }
  return { tone: "ok", text: `Finished: ${accuracy} of the test digits read correctly.` };
}

export type Guess = { digit: number; p: number };

/** The network's ``n`` most likely digits, most likely first. */
export function topGuesses(probabilities: number[], n = 3): Guess[] {
  return probabilities
    .map((p, digit) => ({ digit, p }))
    .sort((a, b) => b.p - a.p)
    .slice(0, n);
}

/** The feature map with the most total response: the filter that found the most of its pattern. */
export function strongestMap(maps: Uint8Array[]): number {
  let best = 0;
  let bestSum = -1;
  maps.forEach((map, i) => {
    let sum = 0;
    for (const v of map) sum += v;
    if (sum > bestSum) {
      best = i;
      bestSum = sum;
    }
  });
  return best;
}

const percent = (p: number) => (p >= 0.9995 ? "over 99.9%" : `${(p * 100).toFixed(1)}%`);

/** The network scene in words, from the same numbers it draws: what a screen reader announces. */
export function describeNetwork({
  subject,
  predicted,
  probabilities,
  maps,
}: {
  subject: string;
  predicted: number;
  probabilities: number[];
  maps: Uint8Array[];
}): string {
  const [first, second] = topGuesses(probabilities, 2);
  const runnerUp = second && second.p >= 0.001 ? `, then ${percent(second.p)} for ${second.digit}` : "";
  return (
    `${subject} goes in as 784 numbers. Pattern ${strongestMap(maps) + 1} finds the most. ` +
    `Then 1,352 spots vote: ${percent(first?.p ?? 0)} for ${predicted}${runnerUp}.`
  );
}

/** The most frequent mistake in a confusion matrix (rows: true digit, columns: what was read). */
export function mostConfused(confusion: number[][]): { truth: number; readAs: number; count: number } | null {
  let worst: { truth: number; readAs: number; count: number } | null = null;
  confusion.forEach((row, truth) =>
    row.forEach((count, readAs) => {
      if (truth !== readAs && count > 0 && (!worst || count > worst.count)) worst = { truth, readAs, count };
    }),
  );
  return worst;
}
