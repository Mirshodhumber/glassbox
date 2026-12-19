# The token engine — design

**Date:** 18 December 2026 · **Status:** approved by the owner ("Build it") · **Replaces:** the
review-sentiment journey (old Phase 6b) and the coding-helper design, which is set aside.

## Why

The owner's words: *"I don't need many features. I need a machine like a car engine that shows how
each token is calculated, and each part of it explains the process."*

Glassbox already shows two models working step by step. This adds the one people ask about most:
how a language model turns text into the next word. It should feel like an engine with the hood
open. You type the start of a sentence and watch one token at a time go through every part, with
the real numbers moving, until the next token comes out and drops back in. Every part says what it
does in plain words, and an engineer can open it up to see the formula, the exact numbers and the
code.

Claude cannot be shown this way. The Claude API returns the finished text and token counts, and
nothing from inside the model. So the engine runs a small model of our own, built the same way as
the large ones.

## Goals

1. **One real language model, small enough to see whole.** A decoder-only transformer (the design
   behind GPT and Claude), trained by Glassbox on real text, with every calculation for every token
   available to inspect.
2. **The engine view.** For each new token: tokenize → embed → for each layer (norm, attention
   heads, add back, norm, feed-forward, add back) → final norm → a score for every token in the
   vocabulary → probabilities → pick one → append it and go again.
3. **Every part explains itself.** A plain sentence, the numbers going in and coming out, the
   formula, and the real code it runs.
4. **Gauges like an engine's.** Multiply-adds for each part and for the whole token (worked out from
   the shapes, and the working shown), and the time each part really took on the server.
5. **Honest throughout.** Real weights from a recorded training run, real choices including bad
   ones, and slow motion always labelled as slow motion.

## Non-goals

- Showing Claude's internals (not possible through the API).
- A chatbot, or text quality anywhere near a large model.
- Training in the browser or at every server start.
- PyTorch or any deep-learning framework.
- More journeys or features beyond this one.

## Anti-goals (a failure even if it works)

- A number on screen that the model did not compute.
- An animation that is not driven by the real forward pass.
- A wall of numbers with nothing saying what they mean.
- Suggesting the tiny model is as capable as Claude.

## Constraints

- **NumPy only**, as in the other journeys: every step is readable code, and the server stays small
  enough for free hosting. Shipped weights under 2 MB.
- **Fast:** generating 32 tokens with full instrumentation takes well under a second on one CPU.
- **Data license:** the TinyStories dataset is CDLA-Sharing-1.0. The sample committed to the repo is
  shared under the same terms, with a README naming the source; the rest of the repo stays MIT. The
  trained weights are a result of the data, which that license leaves free.
- **Works everywhere:** phones and browsers without WebGL. The engine is drawn in 2D (SVG and HTML),
  not three.js, because clarity matters more here than depth.

## Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **A. Our own tiny transformer in NumPy, trained once by a script in the repo, weights committed** | Every number is ours to show; training is real and reproducible; small text quality | **Chosen** |
| B. Run a small open pretrained model (e.g. GPT-2 small, 124M weights, about 500 MB) | Better text, but too big for free hosting, its training can't be shown, and its parts are too large to display | Rejected |
| C. Use Claude through the API | Impossible: no internals come back | Ruled out |
| D. Train at every server start, like the digits network | Training takes many minutes in NumPy, on every start | Rejected |

## The model

**Tokenizer: byte-level byte-pair encoding (BPE), 1,024 tokens.** The base is the 256 possible bytes,
so any text a visitor types can be encoded, including emoji. 767 merges are learned from the stories:
the most frequent pair of neighbouring tokens is merged into a new token, again and again. One more
token marks the end of a story. Words are
split off with their leading space (as GPT-2 does), so `" happy"` and `"happy"` can be different
tokens. The station shows the merges each word went through.

**Transformer:**

| Setting | Value |
|---|---|
| Context | 64 tokens |
| Width (numbers per token) | 64 |
| Layers | 2 |
| Attention heads | 4 per layer, 16 numbers each |
| Feed-forward | 256 neurons, GELU |
| Normalisation | LayerNorm before each block (pre-norm) |
| Linear layers | no biases |
| Output | shares the token embedding table (tied weights) |

That is about 168,000 weights; the code computes the exact count and the page shows it.

**Training.** Next-token cross-entropy, Adam with a cosine learning-rate schedule, batches of 32
windows of 64 tokens. Stories are split into training and validation sets before tokenizing, so the
validation loss measures stories the model never saw. At checkpoints the run records training and
validation loss, plus what the model writes from a few fixed prompts with greedy picking: what it
wrote after a few dozen steps, a few hundred and at the end.

**The script** `apps/api/scripts/train_token_engine.py` writes three files the server ships with:
`weights.npz`, `tokenizer.json` and `training.json` (settings, data hash, the loss curve, the
samples, how long it took). A test loads the shipped weights, recomputes the validation loss on the
committed validation stories, and checks it matches `training.json`. That proves the weights on the
server are the ones the recorded run produced.

## The engine (backend)

`engine.py` runs the model one token at a time and keeps everything for the position being
predicted from:

- the token and its id, its embedding row, the position row and their sum;
- for each layer: the normalised vector; its query, key and value per head; each head's attention
  weights over every earlier token; the attention output; the stream after adding it back; the
  normalised vector again; all 256 feed-forward neurons after GELU; the block output; the stream
  after adding it back;
- the final normalised vector, the ten highest-scoring tokens with their scores and probabilities,
  the random number drawn and the token it landed on;
- multiply-adds per part, from the shapes, and the time each part took.

The instrumented pass is the plain forward pass with values kept along the way. A test checks the
two give identical probabilities.

**Endpoint:** `POST /api/v1/predict/next-tokens` with `text` (1–200 characters), `max_new_tokens`
(1–40), `temperature` (0 to 1.5; 0 always takes the top token) and an optional `seed`. It returns
every step. Each request is recorded as a run with a span for tokenizing and one per new token, carrying
each part's time and multiply-adds, so it also appears in the run viewer. (One span per part would
mean hundreds of database writes per request.) Numbers are rounded to 4 decimals to keep the response small.

## Journey 3: "How a language model writes"

Four stations, few and deep:

1. **The stories** (`stories`). What it learned from: how many stories, words and tokens, a few
   example stories, the most common tokens.
2. **Tokens** (`tokens`). Type any text and see it split into tokens, the merges each word went
   through, and the ids. Why tokens, not letters or whole words.
3. **Learning** (`learning`). The recorded loss curves, in plain words ("how surprised it was by the
   real next token"), and what it wrote at each checkpoint, from babble to sentences.
4. **The engine** (`engine`). The heart of it, below.

## The engine view

```text
[ Once upon a time ............ ] [Run]   temperature ──●──   speed ──●──   ▶  ❚❚  step
 Once upon a time ┃ there  was  a ...      (each new token is clickable to inspect it again)

 TOKEN ──► EMBED ──► LAYER 1 ────────────────────► LAYER 2 ──────────► OUTPUT ──► PICK
 " time"   id 532    norm → attention (4 heads) → +    norm → attention → +    scores     " there" 34%
           64 nums   norm → feed-forward (256) → +     norm → feed-forward → +  softmax    dice 0.27
 ═══════ the stream: 64 numbers as a colour strip, changing at every part ════════════════════
 gauges: this part 8,192 multiply-adds · this token 310,000 · 0.04 ms (replayed slowly to follow)
 ┌ explain: what this part does · numbers in and out · the formula · the code ┐
```

- Each part is a machine component. The active part lights up and the colour strip (the token's 64
  numbers, the "stream" every layer reads and adds to) updates as it passes.
- **Attention:** for each head, bars over the earlier tokens show how much it reads each one, and
  lines connect the token to the ones it reads most.
- **Feed-forward:** a strip of 256 neurons; the strongest are named by number with their values.
- **Output:** the ten likeliest next tokens as bars. **Pick:** the random number and the band it
  lands in, so temperature is visible as the bars flattening or sharpening.
- **Gauges:** multiply-adds for the part and the token so far, and measured server time. A line says
  the token was computed in a few milliseconds and is being replayed slowly.
- **Controls:** Run, play and pause, step one part, speed, temperature, and clicking any new token to
  inspect it.
- **Phones:** the parts stack top to bottom.

## Explanations

Each station has MDX narration with a "Go deeper" panel (math and code quotes, checked word for word
by the existing content test). Each engine part also carries a short plain explanation and its
formula, shown when selected.

## Testing

- **Tokenizer:** any text round-trips, emoji included; merges apply in the order learned; known
  words split as expected.
- **Model:** shapes; a numerical gradient check in float64 for every weight group; a tiny model
  memorises one sentence; changing a later token never changes earlier outputs (the causal mask).
- **Engine:** probabilities add to 1; temperature 0 picks the top token; the same seed gives the same
  text; the instrumented and plain passes agree; part multiply-adds add up to the token's total;
  input limits.
- **Shipped weights** reproduce the recorded validation loss.
- **Endpoint:** validation errors, and a run recorded with its spans.
- **Frontend:** stepping, the explain panel, the phone layout, and the narration checks.

## Left to the builder

Exact station summaries and wording, the checkpoint schedule and sample prompts, colours within the
existing design system, the number of steps if training time needs it, and whether the assistant's
search corpus picks up the new narration in this change.

## Risks

- **Training time in NumPy.** If the planned run would take over about an hour, train for fewer
  steps and record what was actually done.
- **Text quality.** A model this small writes simple, wandering stories. The pages say so.
- **Depends on pull request #6**, which adds multi-journey support. This work is built on that
  branch.
