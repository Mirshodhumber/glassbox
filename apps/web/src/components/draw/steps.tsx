import type { ReactNode } from "react";

import { NumberTable } from "@/components/tour/parts";
import { fromInk, inkFrom, type Moment, NO_WORD, type Painter, PIXELS, STEPS_2020, WORDS } from "@/lib/pictures/engine";
import { drawing } from "@/lib/pictures/memo";
import { Static } from "@/lib/pictures/random";
import { readPrompt } from "@/lib/pictures/words";
import { sourceUrl } from "@/lib/site";

import { Framed, Picture, PromptTiles } from "./parts";
import { COMPARE, GRID, HALFWAY, type Scene, STOPS } from "./state";

/** One step: what it says, what you do, and what the machine shows while you do it. */
export type Step = {
  name: string;
  text: (s: Scene) => ReactNode;
  act?: (s: Scene) => ReactNode;
  belt: (s: Scene) => ReactNode;
  works: (s: Scene) => ReactNode;
  deep: (s: Scene) => ReactNode;
};

const comma = (n: number) => n.toLocaleString("en-US");
const percent = (v: number) => `${Math.round(v * 100)}%`;
const PYTHON = "apps/api/src/glassbox_api/journeys/pictures";

/** The code behind a step: the Python that trained the model, or the copy that runs on this page. */
function CodeLink({ file, children }: { file: string; children: ReactNode }) {
  return (
    <p>
      <a href={sourceUrl(file.includes("/") ? file : `${PYTHON}/${file}`)}>{children}</a>
    </p>
  );
}

const promptOf = (s: Scene) => readPrompt(s.state.prompt);
const wordOf = (s: Scene) => promptOf(s).word;
/** How the asked-for number is named in a sentence. */
const named = (word: number) => (word === NO_WORD ? "no number" : `a ${WORDS[word]}`);
const drawn = (s: Scene, stops = STOPS): Moment[] => drawing(s.painter, s.state.seed, wordOf(s), s.state.push, stops);
const PromptBelt = (s: Scene) => <PromptTiles prompt={promptOf(s)} />;

/** The same buried digit every time for a given word, so dragging the slider only changes the amount. */
const buryingStatic = (word: number) => new Static(500 + word).picture(PIXELS);

/* ---------- 1. What is it drawing? ---------- */

export const HALFWAY_TEXT = (
  <>
    <p>A machine is halfway through drawing a number. Someone told it which one, in words.</p>
    <p>
      It started from nothing but static, and it&apos;s still cleaning it up. <b>Which number do you think it is?</b>
    </p>
  </>
);

function Halfway(s: Scene) {
  const moment = drawn(s)[HALFWAY];
  return (
    <div className="pictures one">
      <Framed picture={moment.picture} caption={`Stop ${HALFWAY + 1} of ${STOPS}`} label="A picture halfway between static and a number" />
    </div>
  );
}

function YourGuess(s: Scene) {
  const guess = s.state.guess.trim();
  const word = wordOf(s);
  const asked = <>It was asked for “{s.state.prompt.trim() || "nothing"}”.</>;
  if (!guess) return <p>{asked}</p>;
  const said = readPrompt(guess).word;
  return (
    <p>
      You said <b className="now">{guess}</b>. {asked}
      {said === word && word !== NO_WORD ? " You saw it before the machine had finished." : ""}
    </p>
  );
}

/* ---------- 3. It practised on spoiled pictures ---------- */

function Buried({ painter, state }: Scene) {
  const clean = fromInk(painter.examples[state.example]);
  const amount = Math.max(0.02, state.spoiled);
  const spoiled = painter.spoil(clean, buryingStatic(state.example), amount);
  const guess = painter.guessFrom(spoiled, amount, painter.answer(spoiled, amount, state.example));
  return (
    <>
      <div className="pictures">
        <Framed picture={painter.examples[state.example]} caption={`A real ${WORDS[state.example]}`} label={`A handwritten ${WORDS[state.example]}`} />
        <Framed picture={spoiled} caption={`Under ${percent(amount)} static`} label={`The same ${WORDS[state.example]} under static`} />
        <Framed picture={guess} caption="What it thinks is underneath" label="The machine's guess of the clean picture" />
      </div>
      <p className="note" role="status">
        {amount < 0.4
          ? "With a little static, it finds the real one almost exactly."
          : amount < 0.8
            ? "It still finds the shape, though the details are its own."
            : `Under this much static there's almost nothing left to find, so it can only guess what a ${WORDS[state.example]} usually looks like.`}
      </p>
    </>
  );
}

/* ---------- 4. It cleans up a little at a time ---------- */

function Cleaning(s: Scene) {
  const moments = drawn(s);
  const at = Math.min(s.state.stop, moments.length - 1);
  const done = at === moments.length - 1;
  return (
    <>
      <div className="pictures">
        <Framed picture={moments[at].picture} caption={done ? "Finished" : `The picture at stop ${at + 1}`} label="The picture so far" />
        <Framed picture={moments[at].guess} caption="Its guess of the finished picture" label="What the machine expects to end up with" />
      </div>
      <div className="film" role="group" aria-label="Every stop">
        {moments.map((m, i) => (
          <button key={i} type="button" aria-pressed={i === at} aria-label={i === moments.length - 1 ? "Finished" : `Stop ${i + 1}`} onClick={() => s.set({ stop: i, playing: false })}>
            <Picture picture={m.picture} label="" />
          </button>
        ))}
      </div>
      <p className="note" role="status">
        {done
          ? `Finished: ${named(wordOf(s))}, cleaned out of static number ${s.state.seed} in ${STOPS} stops.`
          : `${percent(moments[at].time)} static left. Its guess is ahead of the picture: it knows roughly where it's going before the details are there.`}
      </p>
    </>
  );
}

/* ---------- 5. Your words steer it ---------- */

function Steering(s: Scene) {
  const { painter, state } = s;
  const word = wordOf(s);
  const moments = drawn(s);
  const halfway = moments[HALFWAY];
  const told = word === NO_WORD ? null : painter.guessFrom(halfway.picture, halfway.time, painter.answer(halfway.picture, halfway.time, word));
  const plain = painter.guessFrom(halfway.picture, halfway.time, painter.answer(halfway.picture, halfway.time, NO_WORD));
  return (
    <>
      <p className="lead">Halfway through, it asks itself twice:</p>
      <div className="pictures">
        <Framed picture={plain} caption="Its guess with no words" label="What it expects with no words" />
        {told && <Framed picture={told} caption="Its guess with your words" label="What it expects with your words" />}
        {told && (
          <Framed
            picture={told.map((v, i) => (v - plain[i]) / 2)}
            difference
            caption="What your words add"
            label="Where your words add ink, in yellow, and take it away, in pink"
          />
        )}
      </div>
      <p className="lead">After all {STOPS} stops:</p>
      <div className="pictures">
        <Framed picture={moments[moments.length - 1].picture} caption={`Finished, pushed ${state.push} times`} label="The finished picture" />
      </div>
      <p className="note" role="status">
        {word === NO_WORD
          ? "It found no word it knows in what you wrote, so it draws with no words at all. It knows only ten: zero to nine."
          : state.push === 0
            ? "At zero it ignores your words completely, and draws whatever the static leans towards."
            : state.push < 1
              ? "Below one it follows your words less than it learned to."
              : "Yellow is where your words add ink, pink is where they take it away."}
      </p>
    </>
  );
}

/* ---------- 6. Same words, new static ---------- */

function Grid(s: Scene) {
  const word = wordOf(s);
  return (
    <>
      <div className="pictures grid">
        {Array.from({ length: GRID }, (_, i) => {
          const seed = s.state.gridSeed + i;
          const done = drawing(s.painter, seed, word, s.state.push, STOPS);
          return (
            <button key={seed} type="button" className={seed === s.state.seed ? "on" : ""} onClick={() => s.set({ seed })}>
              <Framed picture={done[done.length - 1].picture} caption={`Static ${seed}`} label={`${named(word)} from static number ${seed}`} />
            </button>
          );
        })}
      </div>
      <p className="note">Tap one to keep its static for the other steps.</p>
    </>
  );
}

/* ---------- 7. How it learned ---------- */

/** What to notice at each saved moment of training. One line per checkpoint, in order. */
export const LEARNING_NOTES = [
  "Random numbers: whatever it is told, it hands back static.",
  "The edges have turned to blank paper, and faint shapes are appearing.",
  "Every number is there, with stray dots around it.",
  "Most are clean. The 2 and the 5 are still messy.",
  "Cleaner strokes.",
  "Close to finished.",
  "It hardly changes now.",
  "Finished.",
];

function Learned({ painter, state }: Scene) {
  const checkpoint = painter.learning[state.learned];
  const all = inkFrom(checkpoint.drawings);
  const worst = Math.max(...painter.learning.map((c) => c.loss));
  return (
    <>
      <div className="pictures row">
        {WORDS.map((w, i) => (
          <Framed key={w} picture={all.slice(i * PIXELS, (i + 1) * PIXELS)} caption={w} label={`Its ${w} after ${comma(checkpoint.round)} rounds`} />
        ))}
      </div>
      <p className="note" role="status">
        {LEARNING_NOTES[state.learned]}
      </p>
      <p className="lead">How far off its answers were, on 1,000 handwritten numbers it never practised on</p>
      <div className="grow">
        {painter.learning.map(({ round, loss }, i) => (
          <div key={round}>
            <span>{comma(round)}</span>
            <span>
              <i className={i === state.learned ? "pick" : ""} style={{ width: `${(loss / worst) * 100}%` }} />
            </span>
            <span>{loss.toFixed(2)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/* ---------- 8. Newer machines need fewer stops ---------- */

function Compare(s: Scene) {
  const { painter, older, state } = s;
  const stops = COMPARE[state.compared];
  const word = wordOf(s);
  const column = (machine: Painter | null, year: string) => {
    if (!machine) {
      return (
        <div className="twin">
          <p className="year">{year}</p>
          <p role={s.olderFailed ? "alert" : undefined}>{s.olderFailed ? "The 2020 twin didn't load. Check your connection." : "Loading the 2020 twin…"}</p>
        </div>
      );
    }
    const done = drawing(machine, state.seed, word, state.push, stops);
    const at = machine.readable.stops.indexOf(stops);
    const right = at === -1 ? null : machine.readable.right[at];
    return (
      <div className="twin">
        <p className="year">{year}</p>
        <Framed picture={done[done.length - 1].picture} caption={`${stops} ${stops === 1 ? "stop" : "stops"}`} label={`The ${year} recipe after ${stops} stops`} />
        {right !== null && (
          <>
            <div className="bar">
              <span className="track" aria-hidden>
                <i style={{ width: `${right}%` }} />
              </span>
            </div>
            <p className="note">{right} of 100 come out</p>
          </>
        )}
      </div>
    );
  };
  return (
    <>
      <div className="twins">
        {column(older, "2020")}
        {column(painter, "2024")}
      </div>
      <p className="note" role="status">
        {stops === 1
          ? "In one stop, the 2024 recipe gives its single best guess: clear, if soft. The 2020 recipe is still static. It has to name all the static at the first stop, and from pure static its small mistakes are blown up about 150 times."
          : stops === 2
            ? "Two stops, and the 2020 recipe is still static: its first stop goes wrong in the same way."
            : stops === 4
              ? "From 4 stops, both come out, though the 2020 one is more smudged."
              : "With enough stops, both draw well. The difference is how many stops they need, and every stop takes time."}{" "}
        A drawing comes out when the handwriting machine from this site reads it as the number asked for, and it has no more ink than real handwriting.
      </p>
    </>
  );
}

/* ---------- 9. How the big ones are different ---------- */

function Sizes() {
  return (
    <>
      <svg className="sizes" viewBox="0 0 640 340" role="img" aria-label="A tiny square for this machine's 28 by 28 picture beside much larger squares for 512 and 1,024 pixel pictures">
        <g fill="none" stroke="var(--color-edge)" strokeWidth="3">
          <rect x="300" y="8" width="320" height="320" />
          <rect x="140" y="168" width="160" height="160" />
        </g>
        <rect x="114" y="319" width="9" height="9" fill="var(--color-now)" />
        <g fill="var(--color-ink)" fontSize="18">
          <text x="8" y="292">
            This machine:
          </text>
          <text x="8" y="314">
            28 × 28, grey
          </text>
          <text x="150" y="195">
            512 × 512, colour
          </text>
          <text x="150" y="217">
            Stable Diffusion, 2022
          </text>
          <text x="312" y="36">
            1,024 × 1,024, colour
          </text>
          <text x="312" y="58">
            Stable Diffusion 3 and FLUX.1, 2024
          </text>
        </g>
      </svg>
      <p className="note">Squares drawn to scale, side for side. The bigger machines also have three colours for every square.</p>
    </>
  );
}

const SD_NUMBERS = 860e6 + 123e6;
const FLUX_NUMBERS = 12e9;

/* ---------- the nine steps ---------- */

export const STEPS: readonly Step[] = [
  {
    name: "What is it drawing?",
    text: () => HALFWAY_TEXT,
    belt: (s) => <Halfway {...s} />,
    works: () => null,
    deep: ({ painter }) => (
      <p>
        Nothing is shown yet. The machine behind the cover holds {comma(painter.weights)} numbers. It learned all of them from 6,000 handwritten numbers.
      </p>
    ),
  },
  {
    name: "It starts from static",
    text: (s) => (
      <>
        <YourGuess {...s} />
        <p>Every picture begins as 784 dots, one for each square of a 28 by 28 grid, each set to a random shade.</p>
        <p>There&apos;s no {wordOf(s) === NO_WORD ? "number" : WORDS[wordOf(s)]} in it yet, and no other number either. Press the button for new static.</p>
      </>
    ),
    act: (s) => (
      <button type="button" className="btn btn-main" onClick={() => s.set({ seed: 1 + Math.floor(Math.random() * 9999) })}>
        New static
      </button>
    ),
    belt: PromptBelt,
    works: (s) => {
      const first = drawn(s)[0];
      return (
        <>
          <div className="pictures one">
            <Framed picture={first.picture} caption={`Static number ${s.state.seed}`} label="784 random dots" />
          </div>
          <p className="note">The same static number always gives the same dots, so every step after this one starts from these.</p>
        </>
      );
    },
    deep: (s) => {
      const first = drawn(s)[0].picture;
      return (
        <>
          <p className="values">{Array.from(first.slice(0, 28), (v) => v.toFixed(2)).join("  ")}</p>
          <p className="note">
            The first row of 28 dots. Each is drawn from a bell curve with average 0 and spread 1; ink is 1 and paper is −1, so most dots land in between. The
            static number seeds a Mulberry32 generator, and the Box–Muller method turns its even numbers into bell-curve ones, exactly as in the Python
            that tested this page.
          </p>
          <CodeLink file="apps/web/src/lib/pictures/random.ts">The code that makes the static</CodeLink>
        </>
      );
    },
  },
  {
    name: "It practised on spoiled pictures",
    text: ({ painter }) => (
      <>
        <p>
          Before it could draw, it practised. It took real handwritten numbers and buried each one under a random amount of static. Then it had to say what
          was underneath.
        </p>
        <p>
          After each answer, all {comma(painter.weights)} of its numbers were nudged to make the next one a little better. It practised on about 5 million
          spoiled pictures. <b>Drag the slider</b> to bury this one.
        </p>
      </>
    ),
    act: ({ state, set }) => (
      <>
        <label>
          How much static: {percent(Math.max(0.02, state.spoiled))}
          <input type="range" min={0.02} max={1} step={0.02} value={state.spoiled} onChange={(e) => set({ spoiled: Number(e.target.value) })} />
        </label>
        <div className="ends">
          <span>A little</span>
          <span>Only static</span>
        </div>
        <div className="digits" role="group" aria-label="Which number to bury">
          {WORDS.map((w, i) => (
            <button key={w} type="button" className="btn" aria-pressed={i === state.example} onClick={() => set({ example: i })}>
              {i}
            </button>
          ))}
        </div>
      </>
    ),
    belt: ({ state }) => <PromptTiles prompt={readPrompt(WORDS[state.example])} />,
    works: (s) => <Buried {...s} />,
    deep: ({ painter, state }) => {
      const amount = Math.max(0.02, state.spoiled);
      return (
        <>
          <p>
            It doesn&apos;t answer with a picture. It answers with 784 numbers that point from the clean picture towards the static. The picture it thinks is
            underneath is the spoiled one minus that answer times the amount of static: here, minus {amount.toFixed(2)} times the answer.
          </p>
          <NumberTable
            head={["", ""]}
            rows={[
              ["Handwritten numbers it practised on", "6,000 (600 of each)"],
              ["Rounds of practice", "40,000"],
              ["Spoiled pictures in each round", "128"],
              ["One in seven had its word taken away", "so it also learned to draw with no words"],
              ["How far off it was at the end", painter.learning[painter.learning.length - 1].loss.toFixed(3)],
            ]}
          />
          <p className="note">
            Engineers call this training a flow-matching model: the spoiled picture is a straight blend, (1 − t) × picture + t × static, and the answer
            should be static − picture. “How far off” is the average squared difference over all 784 numbers.
          </p>
          <CodeLink file="train.py">The code that trained it</CodeLink>
        </>
      );
    },
  },
  {
    name: "It cleans up a little at a time",
    text: (s) => (
      <>
        <p>
          Now it draws for real, from static number {s.state.seed} and your words. It can&apos;t clean everything in one go, so it stops {STOPS} times.
        </p>
        <p>
          At each stop it guesses the finished picture, then moves every dot a small way towards it. <b>Press Play</b>, or tap any stop below.
        </p>
      </>
    ),
    act: ({ state, set }) => (
      <>
        <button
          type="button"
          className="btn btn-main"
          onClick={() => set(state.playing ? { playing: false } : { playing: true, stop: state.stop >= STOPS ? 0 : state.stop })}
        >
          {state.playing ? "Pause" : state.stop >= STOPS ? "Play again" : "Play"}
        </button>
        <label className="space">
          {state.stop >= STOPS ? "Finished" : `Stop ${state.stop + 1} of ${STOPS}`}
          <input type="range" min={0} max={STOPS} value={state.stop} onChange={(e) => set({ stop: Number(e.target.value), playing: false })} />
        </label>
      </>
    ),
    belt: PromptBelt,
    works: (s) => <Cleaning {...s} />,
    deep: (s) => {
      const moments = drawn(s);
      return (
        <>
          <NumberTable
            head={["Stop", "Static left", "How far it moves"]}
            rows={moments.slice(0, -1).map((m, i) => [i + 1, percent(m.time), `${percent(m.time - (moments[i + 1]?.time ?? 0))} of the way`])}
          />
          <p className="note">
            At each stop: picture ← picture − (how far to move) × answer. Each stop asks the network twice (with and without your words, as the next step
            shows), so this picture took {STOPS * 2} runs of {comma(s.painter.weights)} numbers.
          </p>
          <CodeLink file="apps/web/src/lib/pictures/engine.ts">The code running on this page</CodeLink>
        </>
      );
    },
  },
  {
    name: "Your words steer it",
    text: () => (
      <>
        <p>How does it know what to draw? At every stop it asks itself twice: once with your words and once with no words at all.</p>
        <p>
          The difference is what your words add. It then pushes the picture further that way, and the dial sets how far. <b>Change the words</b>, or turn
          the dial to zero.
        </p>
      </>
    ),
    act: ({ state, set }) => (
      <>
        <label>
          Tell it what to draw
          <input autoComplete="off" maxLength={40} value={state.prompt} onChange={(e) => set({ prompt: e.target.value })} />
        </label>
        <label className="space">
          How hard it follows your words: {state.push}
          <input type="range" min={0} max={6} step={0.5} value={state.push} onChange={(e) => set({ push: Number(e.target.value) })} />
        </label>
        <div className="ends">
          <span>Ignore them</span>
          <span>Follow hard</span>
        </div>
      </>
    ),
    belt: PromptBelt,
    works: (s) => <Steering {...s} />,
    deep: (s) => {
      const row = s.painter.wordRow(wordOf(s));
      return (
        <>
          <p>answer = no-words answer + {s.state.push} × (answer with your words − no-words answer)</p>
          <p className="values">{Array.from(row.slice(0, 16), (v) => v.toFixed(2)).join("  ")} …</p>
          <p className="note">
            Each word is a row of {s.painter.width} numbers that the network adds to everything it works on; above are the first 16 for “
            {wordOf(s) === NO_WORD ? "no words" : WORDS[wordOf(s)]}”. Nobody wrote them: they were learned. Engineers call the dial classifier-free guidance.
            Big machines read whole sentences with a separate text model instead of a table of ten rows.
          </p>
          <p>
            <a href="https://arxiv.org/abs/2207.12598">Classifier-free guidance (Ho and Salimans, 2022)</a>
          </p>
        </>
      );
    },
  },
  {
    name: "Same words, new static",
    text: (s) => (
      <>
        <p>Give it the same words and different static, and it draws a different {wordOf(s) === NO_WORD ? "picture" : WORDS[wordOf(s)]} every time.</p>
        <p>The static decides the details: the slant, the loops, how thick the line is. That&apos;s why asking a picture machine twice never gives the same picture.</p>
      </>
    ),
    act: ({ state, set }) => (
      <button type="button" className="btn btn-main" onClick={() => set({ gridSeed: state.gridSeed + GRID })}>
        Eight more
      </button>
    ),
    belt: PromptBelt,
    works: (s) => <Grid {...s} />,
    deep: (s) => (
      <p className="note">
        Static numbers {s.state.gridSeed} to {s.state.gridSeed + GRID - 1}, {STOPS} stops each, followed {s.state.push} times. Engineers call the static
        number a seed.
      </p>
    ),
  },
  {
    name: "How it learned",
    text: () => (
      <>
        <p>
          It started with random numbers, so at first it could only hand back static. These are the ten numbers it drew from the same static at
          moments during its practice.
        </p>
        <p>
          <b>Drag the slider</b> to watch them appear.
        </p>
      </>
    ),
    act: ({ painter, state, set }) => (
      <>
        <label>
          Rounds of practice: {comma(painter.learning[state.learned].round)}
          <input
            type="range"
            min={0}
            max={painter.learning.length - 1}
            value={state.learned}
            aria-valuetext={`${comma(painter.learning[state.learned].round)} rounds`}
            onChange={(e) => set({ learned: Number(e.target.value) })}
          />
        </label>
        <div className="ends">
          <span>None</span>
          <span>{comma(painter.learning[painter.learning.length - 1].round)}</span>
        </div>
      </>
    ),
    belt: () => <PromptTiles prompt={readPrompt(WORDS.join(" "))} />,
    works: (s) => <Learned {...s} />,
    deep: ({ painter }) => (
      <>
        <NumberTable head={["Rounds", "How far off"]} rows={painter.learning.map((c) => [comma(c.round), c.loss.toFixed(3)])} />
        <p className="note">
          Saved while it trained, not worked out on this page. Each drawing used 50 stops, followed 3 times. Engineers call “how far off” the test loss.
        </p>
        <CodeLink file="train.py">The code that trained it</CodeLink>
      </>
    ),
  },
  {
    name: "Newer machines need fewer stops",
    text: () => (
      <>
        <p>
          This machine uses a recipe from 2022 to 2024, the one behind Stable Diffusion 3 and FLUX.1: it treats the way from static to picture as a
          straight line.
        </p>
        <p>
          Beside it is a twin with the 2020 recipe, which walks back down 1,000 small steps of static. Same size, same practice, same numbers to learn
          from. <b>Drag the slider</b> to give both fewer stops.
        </p>
      </>
    ),
    act: ({ state, set }) => (
      <>
        <label>
          Stops: {COMPARE[state.compared]}
          <input
            type="range"
            min={0}
            max={COMPARE.length - 1}
            value={state.compared}
            aria-valuetext={`${COMPARE[state.compared]} stops`}
            onChange={(e) => set({ compared: Number(e.target.value) })}
          />
        </label>
        <div className="ends">
          <span>1</span>
          <span>{COMPARE[COMPARE.length - 1]}</span>
        </div>
      </>
    ),
    belt: PromptBelt,
    works: (s) => <Compare {...s} />,
    deep: ({ painter, older }) => (
      <>
        <NumberTable
          head={["Stops", ...COMPARE.map(String)]}
          rows={[older, painter].flatMap((m) => (m ? [[m.recipe, ...m.readable.right.map((r) => `${r}%`)]] : []))}
        />
        <p className="note">
          Drawings that come out, out of 100 (ten of each number, each from its own static, followed 3 times), worked out once in Python, not on this
          page. One comes out when the handwriting machine reads it as the right number and no more than {percent(painter.readable.mostInk)} of its
          squares are dark, the most in any of the 6,000 real ones; a picture full of static can fool the reader on its own. The 2020 twin learned to name the static that was added; it adds a little
          fresh static at every stop, as the original did over {comma(STEPS_2020)} steps. The 2024 recipe learned the direction from picture to static and
          walks straight back. The 2020 recipe got faster too: DDIM skips steps without practising again, and today&apos;s fastest machines practise
          copying a slower one in as few as 4 stops.
        </p>
        <p>
          <a href="https://arxiv.org/abs/2006.11239">The 2020 recipe (Ho, Jain and Abbeel)</a>.{" "}
          <a href="https://arxiv.org/abs/2210.02747">Flow matching (Lipman and others, 2022)</a>.{" "}
          <a href="https://arxiv.org/abs/2403.03206">Stable Diffusion 3 (Esser and others, 2024)</a>.{" "}
          <a href="https://arxiv.org/abs/2010.02502">DDIM (Song, Meng and Ermon, 2020)</a>.{" "}
          <a href="https://arxiv.org/abs/2202.00512">Progressive distillation (Salimans and Ho, 2022)</a>.
        </p>
      </>
    ),
  },
  {
    name: "How the big ones are different",
    text: ({ painter }) => (
      <>
        <p>
          The steps are the same: start from static, clean up a little at a time, and let the words steer every stop. What changes is size. FLUX.1 has 12
          billion numbers, about {comma(Math.round(FLUX_NUMBERS / painter.weights / 1000) * 1000)} of these machines.
        </p>
        <p>
          They read whole sentences, through a separate model that learned from hundreds of millions of pictures with captions. They clean a small grid
          that stands for the picture, then paint the full picture from it at the end.
        </p>
        <p>Video machines like Sora clean up static shaped like a whole film, every frame at once.</p>
      </>
    ),
    belt: PromptBelt,
    works: () => <Sizes />,
    deep: ({ painter }) => (
      <>
        <NumberTable
          head={["", "Year", "Numbers", "Reads"]}
          rows={[
            ["This machine", "2026", comma(painter.weights), "ten words"],
            ["Stable Diffusion", "2022", comma(SD_NUMBERS), "a sentence, through CLIP"],
            ["Stable Diffusion 3", "2024", "up to 8,000,000,000", "a sentence, through two CLIPs and T5"],
            ["FLUX.1", "2024", comma(FLUX_NUMBERS), "a sentence"],
          ]}
        />
        <p className="note">
          Before this kind of machine: GANs (2014) had one network draw and another judge, and DALL·E (2021, 12 billion numbers) wrote a picture as 1,024
          pieces, one after another, the way the word machine on the home page writes a story. Stable Diffusion&apos;s small grid is 8 times smaller each
          way than the picture.
        </p>
        <p>
          <a href="https://arxiv.org/abs/1406.2661">GANs (Goodfellow and others, 2014)</a>. <a href="https://openai.com/index/dall-e/">DALL·E (OpenAI, 2021)</a>
          . <a href="https://github.com/CompVis/stable-diffusion">Stable Diffusion (CompVis)</a>.{" "}
          <a href="https://arxiv.org/abs/2103.00020">CLIP, 400 million pictures with captions (Radford and others, 2021)</a>.{" "}
          <a href="https://stability.ai/news/stable-diffusion-3-research-paper">Stable Diffusion 3 (Stability AI, 2024)</a>.{" "}
          <a href="https://bfl.ai/announcing-black-forest-labs/">FLUX.1 (Black Forest Labs, 2024)</a>.{" "}
          <a href="https://openai.com/index/video-generation-models-as-world-simulators/">Sora (OpenAI, 2024)</a>.
        </p>
      </>
    ),
  },
];
