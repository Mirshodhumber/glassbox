# Phase 6a — Journey 2: Read handwritten digits

> **For agentic workers:** executed inline (superpowers:executing-plans). Steps are test-first.

**Goal:** a second journey where visitors watch a small convolutional network learn to read
handwritten digits, from raw pixels to a digit they draw themselves.

**Architecture:** a new `journeys/digits` package beside `house_prices`, registered in the same journey
registry, traced with the same `RunHandle`, viewed in the same flow viewer. Station payloads get their
own `kind`s (`digits_*`) in the existing discriminated union. Training runs off the event loop.

**Tech stack:** NumPy (the network, forward and backward, written out), FastAPI, Next.js, React Three
Fiber for the signature scene.

**Spec:** `docs/design/2026-12-15-glassbox-design.md` §9 (journeys), §14 (Phase 6).

## Global constraints

- Same quality bar as Journey 1: real data, real training, nothing invented; `pace_ms` is slow motion only.
- No new heavy dependency in the API image (it must fit free hosting): NumPy only.
- Every 3D scene has a 2D/text equivalent; reduced motion respected; works at 375 px.
- Typed end to end: the client is regenerated from the OpenAPI schema.

## Rulings made while planning

- **NumPy instead of PyTorch** for the network — the design names PyTorch, but the API image runs on a
  free 512 MB instance and PyTorch alone is ~700 MB installed and ~200 MB of memory once imported. Writing
  the convolution, pooling and backpropagation out in NumPy also fits "glass box": visitors read every
  line that runs. Cost if wrong: Journey 2 can't claim PyTorch; swapping the model module later is local.
- **A balanced 7,000-image MNIST sample** (600 training and 100 test images per digit, seeded), shipped
  with the code (1.2 MB) — so a run trains in seconds and nothing is downloaded at startup.
- **One pull request per journey** — digits now (6a), sentiment next (6b).

## Tasks

1. **Network and data (API).** `digits/dataset.py` loads the sample; `digits/model.py` holds the network
   (8 filters of 3×3 → ReLU → 2×2 max-pool → 10 outputs, softmax cross-entropy, mini-batch SGD).
   Tests: shapes; analytic gradients match numerical ones; one epoch reaches ≥ 85% test accuracy; a huge
   learning rate is reported as diverged, never as NaN.
2. **Traced run, prediction, reference (API).** `digits/pipeline.py` (`load_data`, `scale_pixels`,
   `build_network`, `train` with checkpoint children, `evaluate`, `predict_example`), heavy work via
   `asyncio.to_thread`. `StartRunRequest` becomes a union on `pipeline`. `POST /predict/digits` takes 784
   pixels and returns probabilities and feature maps. Tests for each, including a run that diverges.
3. **Six stations (API).** `data`, `prepare`, `network`, `train`, `evaluate`, `predict`; images travel as
   base64 bytes. Registry entry with dataset credits. Client regenerated.
4. **Journey pages (web).** Generic journey plumbing (no hard-coded house prices in titles, nav, landing);
   six station views; a drawing pad that prepares strokes the way MNIST was prepared; live training.
5. **Signature scene, narration, go deeper (web).** A digit flowing through the layers in 3D with a 2D
   equivalent; MDX narration; math and code excerpts checked by the existing excerpt test.
6. **Check and ship.** Browser at desktop and 375 px; README; self-review; PR.

## Review focus

- A blank or nearly blank drawing gets an honest low-confidence answer, not an error.
- Pixels outside 0–255 or the wrong count are rejected with a problem-details 422.
- A run with a learning rate that blows up ends as "diverged", and the run viewer shows it.
- Two digit runs at once don't freeze the server's other requests (training is off the event loop).
- The journey still loads when the API is asleep or down (placeholders, then "Try again").
