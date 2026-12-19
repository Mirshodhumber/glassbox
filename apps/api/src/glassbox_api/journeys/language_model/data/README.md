# Language-model data

`stories.txt.gz` holds 8,000 short stories from **TinyStories**, joined by `<|endoftext|>` lines:
the first 8,000 stories of `TinyStoriesV2-GPT4-valid.txt` that are plain ASCII once curly quotes are
straightened. `scripts/fetch_tinystories.py` rebuilds it byte for byte.

- **Source:** R. Eldan and Y. Li, *TinyStories: How Small Can Language Models Be and Still Speak
  Coherent English?* (2023), [arXiv:2305.07759](https://arxiv.org/abs/2305.07759). The stories were
  written by GPT-4 using words a young child would know. Downloaded from
  `huggingface.co/datasets/roneneldan/TinyStories` (SHA-256 of the download:
  `6874bae9…0585d`; of `stories.txt.gz`: `0b5bf45a…cce43`).
- **License:** TinyStories is distributed under the Community Data License Agreement, Sharing,
  version 1.0 (CDLA-Sharing-1.0); this sample is shared under the same terms. The model trained on it
  (`weights.npz`, `tokenizer.json`, `training.json`) and the rest of the repository are MIT.
