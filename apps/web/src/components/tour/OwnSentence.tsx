"use client";

import { type FormEvent, useState } from "react";

import { EXAMPLE } from "./state";

const TRIES = [EXAMPLE, "Once upon a time, there was a little", "The little cat was very", "Ben was hungry. He wanted to eat the"];

/** Put any sentence through the same ten steps. */
export function OwnSentence({ current, onUse }: { current: string; onUse: (text: string) => void }) {
  const [text, setText] = useState(current);
  const [empty, setEmpty] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    setEmpty(!clean);
    if (clean) onUse(clean);
  };

  return (
    <section className="own">
      <form onSubmit={submit}>
        <label htmlFor="own-text">Use your own sentence. Stop before the last word.</label>
        <div>
          <input id="own-text" maxLength={120} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} aria-describedby="own-note" />
          <button className="btn">Put it in the machine</button>
        </div>
        <p id="own-note" role={empty ? "alert" : undefined}>
          {empty ? "Type the start of a sentence first." : "It only knows words from young children's stories, so keep it simple."}
        </p>
      </form>
      <div className="tries">
        {TRIES.map((t) => (
          <button key={t} type="button" className="btn" onClick={() => onUse(t)}>
            {t} …
          </button>
        ))}
      </div>
    </section>
  );
}
