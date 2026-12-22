# ADR 0005 — The token engine is a tiny transformer of our own, trained once and shipped as weights

- **Status:** Accepted
- **Date:** 2026-12-19

## Context

Journey 3 opens up a language model and shows every calculation behind each token it writes: the
embedding, every layer's attention and feed-forward, the score for each of the 1,024 tokens, and the
random draw that picks one. That needs every intermediate number of a real model, for every token.

- **Claude's API** returns finished text and token counts, not the numbers inside the model.
- **Open models** have hundreds of millions of weights or more. Recording every vector of every token
  is far too much to send to a browser, and far too slow on free hosting.
- **PyTorch** would hide the math behind library calls and is too big for the free hosting tier, the
  same reason the digits journey uses NumPy.
- **Training** takes tens of minutes on a laptop CPU, so the server can't train at startup.

## Decision

- **A small transformer written in NumPy**: 2 layers, 4 attention heads, 64 numbers per token, 64
  tokens of context, 168,576 weights. Its forward pass and backpropagation are written by hand in
  `journeys/language_model/model.py`, so every line the page quotes is the code that runs.
- **Its own byte-pair tokenizer**, trained on the same stories: 256 bytes plus 767 learned merges plus an
  end-of-story token, 1,024 in all. Any text can be encoded, emoji included, one byte at a time.
- **Trained once, offline**, by `apps/api/scripts/train_token_engine.py`, on an 8,000-story sample of
  TinyStories (committed with its SHA-256). The script writes three files that are committed:
  `weights.npz` (float32, about 630 KB), `tokenizer.json`, and `training.json` (the loss curve,
  checkpoints with sample writing, settings and the data hash). The server only loads them.
- **A test keeps the files honest.** It reloads the weights, recomputes the validation loss and fails
  unless it matches `training.json` to 0.002. It also checks the data hash and the weight count.
- **Every request runs the real model.** `POST /predict/next-tokens` returns every part's vector for
  every new token, rounded to 4 decimals, and records the run as a trace: one span for reading the
  prompt and one per token. The largest allowed request (40 tokens) is about 660 KB of JSON, under
  200 KB gzipped.
- **Slow motion is a replay of real numbers.** The page steps through what the server already computed
  and says how long it actually took.

## Consequences

- Retraining is a manual step. Changing the model code without retraining breaks the reference test,
  which is the point: the page can't quote code that didn't produce the weights.
- A 630 KB binary lives in git. It changes only when the model is retrained.
- The model is tiny, so its stories are often silly. The pages say so, and show its real choices,
  bad ones included.
- `next-tokens` has the same limits as the other prediction endpoints (input bounds, the cap on stored
  runs) but no per-visitor rate limit yet. Each request costs about 0.1 s of CPU and writes up to 42
  spans.
