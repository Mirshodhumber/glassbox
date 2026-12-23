import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { CONTEXT, END, type Reading } from "@/lib/mini/engine";
import { chanceOf, draw, type Favourite, favourites, finish, groupWords, looksBack, matches, multiplications, sayPercent, shown } from "@/lib/mini/words";

import { Arcs } from "./Arcs";
import { Bars, CodeLink, FavouriteWord, greyNote, NumberTable, Stripes, Tiles } from "./parts";
import type { Scene } from "./state";

/** One step of the tour: what it says, what you do, and what the machine shows while you do it. */
export type Step = {
  name: string;
  text: (s: Scene) => ReactNode;
  act?: (s: Scene) => ReactNode;
  belt: (s: Scene) => ReactNode;
  works: (s: Scene) => ReactNode;
  deep: (s: Scene) => ReactNode;
};

const comma = (n: number) => n.toLocaleString("en-US");
const quoted = (text: string) => JSON.stringify(text);
const percentOf = (p: number, digits = 2) => `${(p * 100).toFixed(digits)}%`;
const lastPlace = (s: Scene) => s.sentence.ids.length - 1;

const PlainBelt = (s: Scene) => <Tiles engine={s.engine} ids={s.sentence.ids} />;

/* ---------- 2. It gives every word a chance ---------- */

function YourGuess({ engine, sentence, state }: Scene) {
  const guess = state.guess.trim();
  if (!guess) return null;
  const p = chanceOf(engine, guess, sentence.ids);
  if (guess.toLowerCase() === sentence.favourites[0].word.trim().toLowerCase()) {
    return (
      <p>
        You said <b className="now">{guess}</b>, and that is also its favourite, at {sayPercent(p)}.
      </p>
    );
  }
  return (
    <p>
      You said <b className="now">{guess}</b>. The machine gave it {sayPercent(p)}.
      {p < 0.01 && " That doesn't make you wrong. It has only read children's stories, so its favourites are the words it saw there."}
    </p>
  );
}

/* ---------- 3. It cuts words into pieces ---------- */

function CutWord({ engine, state }: Scene) {
  const word = state.cutWord.trim();
  if (!word) return <p className="note">Type a word to cut it.</p>;
  const ids = engine.encode(` ${word}`);
  return (
    <>
      <div className="tiles cut large">
        {groupWords(engine, ids).map((places) => (
          <span key={places[0]} className="w">
            {places.map((i) => (
              <span key={i}>
                <span className="word now">{shown(engine, ids[i])}</span>
                <span className="under">{ids[i]}</span>
              </span>
            ))}
          </span>
        ))}
      </div>
      <p className="note">
        “{word}” is {ids.length} {ids.length === 1 ? "piece" : "pieces"}. The machine never sees the letters, only the number under each piece: its
        place in the list.
      </p>
    </>
  );
}

/* ---------- 4. Every piece becomes 64 numbers ---------- */

function NumberRows(s: Scene) {
  const { engine } = s;
  const id = s.sentence.ids[s.state.tapped ?? lastPlace(s)];
  const others = matches(engine, id);
  const mine = engine.row(id);
  const order = [...mine.keys()].sort((a, b) => mine[a] - mine[b]);
  const row = (piece: number, style = "") => (
    <div key={piece} className="row">
      <span className={`word ${style}`}>{shown(engine, piece)}</span>
      <Stripes values={engine.row(piece)} order={order} />
    </div>
  );
  return (
    <>
      <div className="rows">
        {row(id, "now")}
        <p>Its closest matches</p>
        {others.slice(0, 3).map((m) => row(m.id))}
        <p>The least alike</p>
        {row(others[others.length - 1].id)}
      </div>
      <p className="note">
        All five are in the same order: lightest to darkest for “{shown(engine, id)}”. The closer a word is, the more it fades the same way.
      </p>
    </>
  );
}

/* ---------- 5. It looks back ---------- */

const readCovered = ({ engine, sentence, state }: Scene): Reading =>
  state.covered === null ? sentence.reading : engine.read(sentence.ids, new Set([state.covered]));

function LookingBack(s: Scene) {
  const { engine, sentence, state, set } = s;
  const last = lastPlace(s);
  const looks = looksBack(readCovered(s));
  const most = Math.max(...looks);
  return (
    <>
      <Tiles
        engine={engine}
        ids={sentence.ids}
        className="looking"
        label="Cover"
        mark={(i) => (i === state.covered ? "off" : i === last ? "now" : "")}
        under={(i) => (
          <>
            <span className="lookbar" style={{ width: `${Math.max(3, (looks[i] / most) * 100)}%` }} />
            <span className="under">{Math.round(looks[i] * 100)}%</span>
          </>
        )}
        onTap={(i) => i !== last && set({ covered: state.covered === i ? null : i })}
      />
      <Arcs looks={looks} />
    </>
  );
}

function Covered(s: Scene) {
  const { engine, sentence, state } = s;
  const [top] = sentence.favourites;
  if (state.covered === null) {
    return (
      <>
        <Bars items={sentence.favourites} />
        <p className="note">Its favourites with every word in view.{greyNote(sentence.favourites)}</p>
      </>
    );
  }
  const now = engine.chances(readCovered(s).end);
  const word = shown(engine, sentence.ids[state.covered]);
  const [was, is] = [top.p, now[top.id]];
  const name = top.text.trim() || "a new line";
  return (
    <>
      <p role="status">
        Without <b>{word}</b>, “{name}”{" "}
        {Math.abs(was - is) < 0.05
          ? `hardly changes: ${sayPercent(was)} before, ${sayPercent(is)} now. The machine wasn't relying on it.`
          : is < was
            ? `drops from ${sayPercent(was)} to ${sayPercent(is)}. That word mattered.`
            : `rises from ${sayPercent(was)} to ${sayPercent(is)}. That word was holding it back.`}
      </p>
      <Bars items={favourites(engine, now, sentence.ids)} before={sentence.chances} />
      <p className="note">Pink lines mark the chances from before. Tap the covered word to bring it back.</p>
    </>
  );
}

/* ---------- 6. It makes up its mind ---------- */

const MOMENTS = ["At the start", "After looking back", "After working it out", "After looking back again", "After working it out again"];
const momentsOf = ({ sentence }: Scene) => [sentence.reading.start, ...sentence.reading.after];

function Moments(s: Scene) {
  const { engine, sentence, state, set } = s;
  const all = momentsOf(s);
  const last = sentence.ids[lastPlace(s)];
  const open = favourites(engine, engine.chances(all[state.moment]), sentence.ids, 3);
  return (
    <>
      <div className="moments">
        {all.map((numbers, i) => {
          const [best] = favourites(engine, engine.chances(numbers), sentence.ids, 1);
          return (
            <button key={i} type="button" aria-pressed={i === state.moment} onClick={() => set({ moment: i })}>
              <span>{MOMENTS[i]}</span>
              <span className="best">
                <i style={{ width: `calc(${best.p} * (100% - 210px))` }} />
                <span className={`word ${best.id === last ? "now" : ""}`}>{i === 0 ? best.text.trim() || "new line" : <FavouriteWord item={best} />}</span>
                {sayPercent(best.p)}
              </span>
            </button>
          );
        })}
      </div>
      <p className="note" role="status">
        {MOMENTS[state.moment]}, its favourites are{" "}
        {open.map((f) => `“${(state.moment ? f.word : f.text).trim() || "new line"}” (${sayPercent(f.p)})`).join(", ")}.
      </p>
    </>
  );
}

/* ---------- 7. It picks one ---------- */

function Spinner({ engine, sentence, state }: Scene) {
  const { picked } = state;
  const chances = engine.chances(sentence.reading.end, state.heat);
  const items = favourites(engine, chances, sentence.ids, 6);
  const rest = 1 - items.reduce((sum, f) => sum + f.p, 0);
  const inList = picked !== null && items.some((f) => f.id === picked.id);
  return (
    <>
      <div className="strip" role="img" aria-label="Each word's chance as a slice of the whole">
        {items.map((f) => (
          <span key={f.id} className={f.id === picked?.id ? "pick" : ""} style={{ width: `${f.p * 100}%` }}>
            {f.p > 0.09 && (f.word.trim() || "new line")}
          </span>
        ))}
        <span className={`rest ${picked && !inList ? "pick" : ""}`}>{rest > 0.2 && "all the others"}</span>
        {picked && <b style={{ left: `${picked.random * 100}%` }} />}
      </div>
      <p role="status">
        {picked && (
          <>
            The pointer landed on <b className="now">{picked.word}</b>, which had a chance of {sayPercent(chances[picked.id])}.
          </>
        )}
      </p>
      <Bars items={items.slice(0, 5)} picked={picked?.id} />
    </>
  );
}

function pickOne({ engine, sentence, state, set }: Scene): void {
  const random = Math.random();
  const id = draw(engine.chances(sentence.reading.end, state.heat), random);
  const word = id === END ? "The end" : finish(engine, id, sentence.ids).trim() || "new line";
  set({ picked: { id, word, random } });
}

/* ---------- 8. Then it does it all again ---------- */

/** It stops when it decides the story is over, or when its memory is full. */
export const isOver = ({ sentence, state }: Scene): boolean =>
  state.story[state.story.length - 1] === END || sentence.ids.length + state.story.length >= CONTEXT;

/** The next piece of the story, drawn the same way as in the step before. */
export function nextPiece({ engine, sentence, state }: Scene): number {
  const { end } = engine.read([...sentence.ids, ...state.story]);
  return draw(engine.chances(end, state.heat), Math.random());
}

function Story(s: Scene) {
  const { engine, sentence, state, set } = s;
  const at = state.opened ?? state.story.length - 1;
  return (
    <>
      <p className="story">
        {sentence.ids.map((id) => engine.text(id)).join("")}
        {state.story.map((id, i) => {
          const text = id === END ? " The end." : engine.text(id);
          const letters = text.trim();
          return (
            <Fragment key={i}>
              {letters && text.slice(0, text.indexOf(letters))}
              <button type="button" className={i === at ? "on" : ""} aria-label={letters || "new line"} onClick={() => set({ opened: i, writing: false })}>
                {letters || (text.includes("\n") ? "↵" : "␣")}
              </button>
              {!letters && text}
            </Fragment>
          );
        })}
      </p>
      {at >= 0 && <Choices {...s} at={at} />}
    </>
  );
}

function Choices(s: Scene & { at: number }) {
  const { engine, sentence, state, set, at } = s;
  const before = [...sentence.ids, ...state.story.slice(0, at)];
  const chosen = state.story[at];
  const chances = engine.chances(engine.read(before).end, state.heat);
  const top = engine.best(chances, 4);
  if (!top.some((c) => c.id === chosen)) top[3] = { id: chosen, p: chances[chosen], text: engine.text(chosen) };
  const items: Favourite[] = top.map((c) => {
    if (c.id === END) return { ...c, text: "The end", word: "The end" };
    return { ...c, word: state.writing ? c.text : finish(engine, c.id, before) };
  });
  return (
    <div className="choices">
      <p className="note">{storyNote(s)}</p>
      <Bars
        items={items}
        picked={chosen}
        onPick={state.writing ? undefined : (id) => set({ story: [...state.story.slice(0, at), id], opened: null, writing: true })}
      />
    </div>
  );
}

function storyNote(s: Scene): string {
  const { state } = s;
  if (state.writing) return "Choosing the next piece. Slowed down so you can follow it.";
  if (state.opened !== null) return "What it could have said here. Tap one to change the story.";
  if (!isOver(s)) return "Stopped. Tap any word above to change it.";
  const why = state.story[state.story.length - 1] === END ? "It decided the story was over." : "Its memory is full, so it stops here.";
  return `${why} Tap any word above to change it.`;
}

/* ---------- 9. How it learned ---------- */

/** What to notice at each saved moment of training. One line per checkpoint, in order. */
export const LEARNING_NOTES = [
  "Random numbers. It just repeats the last word.",
  "It has noticed that commas are common.",
  "Bits of words and speech marks.",
  "Real words, and a girl named Tim.",
  "Whole sentences, though the girl is still Tim.",
  "The girl is Lily, and she has toys.",
  "Sentences that follow each other.",
  "Longer stretches that make sense.",
  "Finished. Simple stories, but nobody wrote them.",
];

/** Small chances are drawn this much longer than on the other steps, so they can be compared. */
const STRETCH = 11;

function Learned({ engine, state }: Scene) {
  return (
    <>
      <p className="story long">
        {engine.learningPrompt}
        <mark>{engine.learning[state.learned].text}</mark>
      </p>
      <p className="note" role="status">
        {LEARNING_NOTES[state.learned]}
      </p>
      <p className="lead">The chance it typically gave the piece that really came next</p>
      <div className="grow">
        {engine.learning.map(({ step, loss }, i) => {
          const chance = Math.exp(-loss);
          return (
            <div key={step}>
              <span>{comma(step)}</span>
              <span>
                <i className={i === state.learned ? "pick" : ""} style={{ width: `${chance * 100 * STRETCH}%` }} />
              </span>
              <span>{percentOf(chance, 1)}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ---------- 10. How ChatGPT is different ---------- */

const GPT3 = 175e9;

function Courts() {
  return (
    <>
      <svg className="courts" viewBox="0 0 640 330" role="img" aria-label="Two tennis courts next to a small dot standing for a postage stamp">
        <g fill="none" stroke="var(--color-edge)" strokeWidth="3">
          {[8, 168].map((y) => (
            <g key={y}>
              <rect x="8" y={y} width="330" height="152" />
              <path d={`M8 ${y + 19}H338M8 ${y + 133}H338M84 ${y + 19}V${y + 133}M262 ${y + 19}V${y + 133}M84 ${y + 76}H262M173 ${y}V${y + 152}`} />
            </g>
          ))}
        </g>
        <rect x="418" y="161" width="4" height="4" fill="var(--color-now)" />
        <path d="M462 132C446 134 430 144 423 158" fill="none" stroke="var(--color-look)" strokeWidth="3" />
        <g fill="var(--color-ink)" fontSize="19">
          <text x="468" y="120">
            This machine:
          </text>
          <text x="468" y="144">
            one postage stamp
          </text>
          <text x="372" y="280">
            GPT-3: two tennis courts
          </text>
        </g>
      </svg>
      <p className="note">The dot is still far too big. At this scale the stamp would be too small to see.</p>
    </>
  );
}

/* ---------- the ten steps ---------- */

/** The first step's words, shown before the machine has loaded. */
export const WHAT_COMES_NEXT = (
  <>
    <p>Read the sentence in the machine. One word is missing at the end.</p>
    <p>
      You already have a feeling for what fits. ChatGPT works from this same question: <b>what comes next?</b>
    </p>
  </>
);

export const STEPS: readonly Step[] = [
  {
    name: "What comes next?",
    text: () => WHAT_COMES_NEXT,
    belt: PlainBelt,
    works: () => null,
    deep: ({ engine }) => (
      <p>
        Nothing is worked out yet. The model behind the cover holds {comma(engine.weights)} numbers. It learned all of them by reading 8,000 short
        stories.
      </p>
    ),
  },
  {
    name: "It gives every word a chance",
    text: (s) => {
      const [top] = s.sentence.favourites;
      return (
        <>
          <YourGuess {...s} />
          <p>It never looks up an answer. It gives every word it knows a chance of coming next, and here are its five favourites.</p>
          <p>
            {sayPercent(top.p)} means that if it finished this sentence 100 times, it would start with “{top.text.trim() || "a new line"}” about{" "}
            {Math.round(top.p * 100)} times.
          </p>
        </>
      );
    },
    belt: PlainBelt,
    works: ({ sentence: { favourites: list } }) => (
      <>
        <Bars items={list} />
        <p className="note">
          These five add up to {sayPercent(list.reduce((sum, f) => sum + f.p, 0))}. Everything else it knows shares the rest.{greyNote(list)}
        </p>
      </>
    ),
    deep: ({ sentence }) => (
      <>
        <NumberTable
          head={["Piece", "Number in its list", "Chance"]}
          rows={sentence.favourites.map((f) => [quoted(f.text), f.id, percentOf(f.p)])}
        />
        <p className="note">Longer words are finished with the machine&apos;s own favourite next pieces; the chance shown is for the first piece.</p>
        <CodeLink file="apps/web/src/lib/mini/engine.ts">The code running on this page</CodeLink>
      </>
    ),
  },
  {
    name: "It cuts words into pieces",
    text: () => (
      <>
        <p>The machine can&apos;t read letters. It has a list of 1,024 pieces of text, and it cuts everything you write into those.</p>
        <p>Common words are one piece. Rare words need several.</p>
      </>
    ),
    act: ({ state, set }) => (
      <label>
        Try a long word, or your name
        <input autoComplete="off" maxLength={30} value={state.cutWord} onChange={(e) => set({ cutWord: e.target.value })} />
      </label>
    ),
    belt: ({ engine, sentence }) => <Tiles engine={engine} ids={sentence.ids} className="cut" />,
    works: (s) => <CutWord {...s} />,
    deep: ({ engine, sentence }) => (
      <>
        <NumberTable head={["Piece", "Number in its list"]} rows={sentence.ids.map((id) => [quoted(engine.text(id)), id])} />
        <p className="note">
          Engineers call a piece a token. A space belongs to the word after it. The pieces were chosen by joining the most common pairs of letters, 767
          times.
        </p>
        <CodeLink file="tokenizer.py">The code that chose the pieces</CodeLink>
      </>
    ),
  },
  {
    name: "Every piece becomes 64 numbers",
    text: () => (
      <>
        <p>A computer can only work with numbers. So each piece has its own row of 64 of them, drawn here as light and dark stripes.</p>
        <p>
          Nobody wrote these numbers. The machine found them by reading, and words used in the same way ended up with similar ones.{" "}
          <b>Tap a word</b> to see its closest matches.
        </p>
      </>
    ),
    belt: (s) => (
      <Tiles
        engine={s.engine}
        ids={s.sentence.ids}
        label="Show the numbers for"
        mark={(i) => (i === (s.state.tapped ?? lastPlace(s)) ? "now" : "")}
        onTap={(tapped) => s.set({ tapped })}
      />
    ),
    works: (s) => <NumberRows {...s} />,
    deep: (s) => {
      const id = s.sentence.ids[s.state.tapped ?? lastPlace(s)];
      return (
        <>
          <p className="values">{Array.from(s.engine.row(id), (v) => v.toFixed(2)).join("  ")}</p>
          <NumberTable
            head={["Most alike", "Closeness (1 is identical)"]}
            rows={matches(s.engine, id)
              .slice(0, 3)
              .map((m) => [shown(s.engine, m.id), m.likeness.toFixed(2)])}
          />
          <p className="note">
            Engineers call this row an embedding. Closeness is the cosine of the angle between two rows. A second row for the word&apos;s place in the
            sentence is added before the next step.
          </p>
        </>
      );
    },
  },
  {
    name: "It looks back",
    text: () => (
      <>
        <p>
          To choose the next word, the last word <b className="look">looks back</b> at the others. A longer bar means it takes more from that word.
        </p>
        <p>
          Does a word matter? <b>Tap it to cover it</b>, and the machine has to work without it.
        </p>
      </>
    ),
    belt: (s) => <LookingBack {...s} />,
    works: (s) => <Covered {...s} />,
    deep: (s) => (
      <>
        <p>It looks back eight different ways, four in each half of the machine. The bars above are the average.</p>
        <NumberTable
          head={["", ...s.sentence.ids.map((id) => shown(s.engine, id))]}
          rows={readCovered(s).looks.flatMap((half, a) =>
            half.map((look, b) => [`Half ${a + 1}, look ${b + 1}`, ...look.map((share) => Math.round(share * 100))]),
          )}
        />
        <p className="note">
          In percent. Engineers call this attention, and each look a head. Where it looks and what changes the answer are not always the same, which is
          why covering a word is the fairer test.
        </p>
        <CodeLink file="engine.py">The Python code that looks back</CodeLink>
      </>
    ),
  },
  {
    name: "It makes up its mind",
    text: (s) => (
      <>
        <p>
          Your sentence passes through the machine in two halves. Each half <b className="look">looks back</b>, then works on what it found.
        </p>
        <p>
          If we stop it early and ask for its answer, we can watch the guess form. At the start it&apos;s only holding the last word,{" "}
          <b className="now">{shown(s.engine, s.sentence.ids[lastPlace(s)])}</b>. By the end it&apos;s holding a guess for the next one.
        </p>
        <p>Tap a moment to see its favourites there.</p>
      </>
    ),
    belt: (s) => <Tiles engine={s.engine} ids={s.sentence.ids} mark={(i) => (i === lastPlace(s) ? "now" : "")} />,
    works: (s) => <Moments {...s} />,
    deep: (s) => (
      <>
        <NumberTable
          head={["Moment", "1st", "2nd", "3rd"]}
          rows={momentsOf(s).map((numbers, i) => [
            MOMENTS[i],
            ...s.engine.best(s.engine.chances(numbers), 3).map((c) => `${quoted(c.text)} ${percentOf(c.p, 1)}`),
          ])}
        />
        <p className="note">
          This applies the machine&apos;s final scoring step to its unfinished numbers after each part. Engineers call that a logit lens. Working it out
          uses 256 small switches in each half; {s.sentence.reading.switches.map((half) => half.filter((v) => v > 0.1).length).join(" and ")} of them
          are clearly on for this word.
        </p>
        <p>
          <Link href="/journeys/language-model/engine">See all sixteen parts of the machine, one at a time</Link>
        </p>
      </>
    ),
  },
  {
    name: "It picks one",
    text: () => (
      <>
        <p>
          Now it draws a word by chance, like a spinner with bigger and smaller slices. That&apos;s why asking ChatGPT the same thing twice can give two
          different answers.
        </p>
        <p>The dial changes the slices. Careful gives nearly everything to the favourite. Wild gives rare words a real chance.</p>
      </>
    ),
    act: (s) => (
      <>
        <label>
          How adventurous should it be?
          <input type="range" min={0.2} max={2} step={0.1} value={s.state.heat} onChange={(e) => s.set({ heat: Number(e.target.value), picked: null })} />
        </label>
        <div className="ends">
          <span>Careful</span>
          <span>Wild</span>
        </div>
        <button type="button" className="btn btn-main" onClick={() => pickOne(s)}>
          Pick a word
        </button>
      </>
    ),
    belt: (s) => <Tiles engine={s.engine} ids={s.sentence.ids} slot={s.state.picked?.word ?? "?"} />,
    works: (s) => <Spinner {...s} />,
    deep: ({ state }) => (
      <>
        <p>
          Dial: {state.heat.toFixed(1)}. Every score is divided by this before it becomes a chance: chance = e^(score ÷ dial), shared out so all 1,024
          add up to 100%.
        </p>
        {state.picked && <p>The random number was {state.picked.random.toFixed(4)}.</p>}
        <p className="note">Engineers call the dial temperature. At 1.0 the slices are exactly the chances you saw in step 2.</p>
      </>
    ),
  },
  {
    name: "Then it does it all again",
    text: () => (
      <>
        <p>
          The new word joins the sentence, and the machine starts over from the first step. One piece at a time, that becomes a story. ChatGPT writes
          this way too, which is why its answers appear bit by bit.
        </p>
        <p>
          <b>Tap anything it wrote</b> to see what else it could have said. Pick another, and the story changes from there.
        </p>
      </>
    ),
    act: ({ state, set }) => (
      <button
        type="button"
        className="btn btn-main"
        onClick={() => set(state.writing ? { writing: false } : { story: [], opened: null, writing: true })}
      >
        {state.writing ? "Stop" : state.story.length ? "Write a new one" : "Write a story"}
      </button>
    ),
    belt: PlainBelt,
    works: (s) => <Story {...s} />,
    deep: ({ sentence, state }) => (
      <>
        <p>
          With {sentence.ids.length} pieces in view, the next one takes {comma(multiplications(sentence.ids.length))} multiplications, because earlier
          work is remembered. It can hold {CONTEXT} pieces at once, then it has to stop. The dial is at {state.heat.toFixed(1)}, where you left it in
          the last step.
        </p>
        <CodeLink file="engine.py">The Python code that writes</CodeLink>
      </>
    ),
  },
  {
    name: "How it learned",
    text: () => (
      <>
        <p>
          Nobody taught it grammar. It started with random numbers, read a bit of a story, guessed the next piece, and saw the real one. Then every
          number was nudged to make that guess a little better.
        </p>
        <p>
          It did this about 12 million times. <b>Drag the slider</b> to see what it wrote along the way.
        </p>
      </>
    ),
    act: ({ engine, state, set }) => (
      <>
        <label>
          Rounds of practice: {comma(engine.learning[state.learned].step)}
          <input
            type="range"
            min={0}
            max={engine.learning.length - 1}
            value={state.learned}
            aria-valuetext={`${comma(engine.learning[state.learned].step)} rounds`}
            onChange={(e) => set({ learned: Number(e.target.value) })}
          />
        </label>
        <div className="ends">
          <span>None</span>
          <span>{comma(engine.learning[engine.learning.length - 1].step)}</span>
        </div>
      </>
    ),
    belt: ({ engine }) => <Tiles engine={engine} ids={engine.encode(engine.learningPrompt)} />,
    works: (s) => <Learned {...s} />,
    deep: ({ engine }) => (
      <>
        <NumberTable
          head={["Rounds", "How surprised it was", `What it wrote after “${engine.learningPrompt}”`]}
          rows={engine.learning.map((c) => [comma(c.step), c.loss.toFixed(2), c.text.replace(/\n/g, " ↵ ").slice(0, 80)])}
        />
        <p className="note">
          Surprise is measured on stories it never practised on. Engineers call it the loss; lower is better. The chance in the bars is e^(−surprise), an
          average over many guesses, and the bars are drawn {STRETCH} times longer than on the other steps so you can compare them. Each round used 2,048
          guesses.
        </p>
        <CodeLink file="train.py">The code that trained it</CodeLink>
      </>
    ),
  },
  {
    name: "How ChatGPT is different",
    text: ({ engine }) => (
      <>
        <p>
          The steps are the same. The size isn&apos;t. This machine is {comma(engine.weights)} numbers. GPT-3, the 2020 model that led to ChatGPT, has
          175 billion: about a million of these machines.
        </p>
        <p>
          ChatGPT also had extra lessons. People showed it good answers and ranked its attempts, so it learned to help rather than just carry on a story.
        </p>
        <p>But it still chooses its words by chance, one piece at a time. That&apos;s why it can sound sure and be wrong.</p>
      </>
    ),
    belt: PlainBelt,
    works: () => <Courts />,
    deep: ({ engine }) => (
      <>
        <p>
          {comma(GPT3)} ÷ {comma(engine.weights)} is about {comma(Math.round(GPT3 / engine.weights))}. A 2 × 2.5 cm stamp times that is about{" "}
          {Math.round((GPT3 / engine.weights) * 0.0005)} square metres. A tennis court is 261.
        </p>
        <p>
          <a href="https://arxiv.org/abs/2005.14165">GPT-3&apos;s size (Brown and others, 2020)</a>.{" "}
          <a href="https://openai.com/index/chatgpt/">How the first ChatGPT was trained (OpenAI, 2022)</a>. OpenAI hasn&apos;t published the size of
          today&apos;s models.
        </p>
      </>
    ),
  },
];
