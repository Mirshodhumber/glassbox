# The picture machine: how a machine draws from words

Date: 25 December 2026. Status: proposed in a pull request, waiting for review.

## What was asked

- A new part of Glassbox that shows how AI makes a picture from a description: how it "knows" what to draw and
  how it produces the picture step by step.
- How picture machines changed from older ones to newer ones, and what improved.
- Buttons and sliders to change how it works and see what happens.
- A look at video.
- Research open-source explainers first, and keep Glassbox a transparent mirror: a real machine, not an animation.

## What the research says

| Finding | Source | What we do with it |
|---|---|---|
| 56 non-experts used Diffusion Explainer, an open-source interactive explainer of Stable Diffusion, and a top blog post. 44 preferred the tool, and rated it higher on guidance, random seed and prompt changes (about 4.2 against 2.9 out of 5) | [Lee and others, Diffusion Explainer, IEEE VIS 2024](https://arxiv.org/abs/2305.03509) ([code, MIT](https://github.com/poloclub/diffusion-explainer)) | A dial for how hard the words are followed, new static on demand, and changing the words, each with something to see |
| Its authors left out the network's inner layers and training, because detail overwhelmed non-experts; a timestep controller let people step through the refinement | same | Step through the stops; inner details sit under "See the real numbers" |
| Beginners learn more from guided, interactive steps with one thing to do each | [Cho and others, CHI 2026](https://poloclub.github.io/papers/26-chi-transformer-explainer.pdf), as in the [home page design](2026-12-22-visual-redesign.md) | Same nine-step glass box as the word machine; you guess first |
| The 2020 recipe spoils a picture over 1,000 steps (beta from 0.0001 to 0.02) and teaches a network to name the noise that was added | [Ho, Jain and Abbeel, DDPM, 2020](https://arxiv.org/abs/2006.11239) | The older twin uses exactly this schedule and target |
| Words steer by asking the same network with and without the words and pushing along the difference | [Ho and Salimans, classifier-free guidance, 2022](https://arxiv.org/abs/2207.12598) | Step 5 shows both guesses, the difference, and the dial |
| Straight paths from data to noise (flow matching) are more efficient than diffusion paths and sample faster | [Lipman and others, 2022](https://arxiv.org/abs/2210.02747) | The main machine uses this recipe |
| Stable Diffusion 3 uses rectified flow, "allows sampling with fewer steps", with 800 million to 8 billion numbers and two CLIP text models plus T5 | [Esser and others, 2024](https://arxiv.org/abs/2403.03206); [Stability AI](https://stability.ai/news/stable-diffusion-3-research-paper) | Step 8 compares the two recipes with the same network and data; step 9 sizes |
| FLUX.1 builds on flow matching and has 12 billion numbers | [Black Forest Labs, 1 August 2024](https://bfl.ai/announcing-black-forest-labs/) | Step 9 |
| Stable Diffusion: 860M-number denoiser, 123M-number CLIP ViT-L/14 text encoder, an autoencoder that shrinks the picture 8 times each way, 512×512 pictures | [CompVis README](https://github.com/CompVis/stable-diffusion) | Step 9: "a small grid that stands for the picture" |
| CLIP learned from 400 million pictures with captions | [Radford and others, 2021](https://arxiv.org/abs/2103.00020) | Step 9: how big machines read sentences |
| DALL·E (2021) was a 12-billion-number transformer writing a picture as 1,024 pieces, one after another | [Ramesh and others, 2021](https://arxiv.org/abs/2102.12092); [OpenAI](https://openai.com/index/dall-e/) | The "before" note in step 9 |
| GANs (2014): one network draws, another judges | [Goodfellow and others, 2014](https://arxiv.org/abs/1406.2661) | Same |
| DDIM made the 2020 recipe 10 to 50 times faster without retraining; distillation gets to 4 steps | [Song, Meng and Ermon, 2020](https://arxiv.org/abs/2010.02502); [Salimans and Ho, 2022](https://arxiv.org/abs/2202.00512) | Said in step 8, so the comparison isn't oversold |
| Sora is a diffusion transformer working on "spacetime patches" in a compressed space, up to a minute of video | [OpenAI, 2024](https://openai.com/index/video-generation-models-as-world-simulators/) | Video is one sentence in step 9; a video machine is out of reach in a browser |

Limits: the Diffusion Explainer study measured preference and self-rated understanding straight after one session,
and was run by the tool's authors. Only testing with real visitors will show whether this design works.

## The idea

The word machine's glass box, holding a different machine. A number is half-drawn out of static; you guess which.
Then the cover comes off and each step opens one more part of how it got there. Every picture on the page is drawn
in the browser by the real model, from static the visitor can name ("static number 42"), so the same number always
gives the same picture.

The machine is small enough to see whole: it draws 28×28 handwritten digits and knows ten words, "zero" to "nine".
Big machines read sentences and paint 1,024×1,024 colour pictures, but they draw the same way: start from static,
clean up a little at a time, and let the words steer every stop.

## The nine steps

| Step | What you do | What is really computed |
|---|---|---|
| 1. What is it drawing? | Guess the number in a half-drawn picture | The real drawing at stop 10 of 20 |
| 2. It starts from static | Get new static | 784 bell-curve numbers from a seeded generator that is identical in Python and TypeScript |
| 3. It practised on spoiled pictures | Bury a real handwritten digit under more or less static | The training spoiling, and the network's guess of what's underneath |
| 4. It cleans up a little at a time | Play, or tap any stop | Each stop's picture and the finished picture it expects |
| 5. Your words steer it | Type words, turn the dial | Its guess with and without your words, what the words add, and the finished picture |
| 6. Same words, new static | Eight more | Eight full drawings |
| 7. How it learned | Drag through its practice | Drawings saved during training |
| 8. Newer machines need fewer stops | Give both recipes fewer stops | Both models drawing live; how many of 100 drawings come out, worked out in Python |
| 9. How the big ones are different | Read | Sizes to scale, with sources |

## How it is built

- **Two models, one network, two recipes.** Each is 734,992 numbers: the picture, a clock (how much static is
  left) and the word go in, 784 answers come out, through two blocks of 256 switches. The network is written in
  NumPy with its gradients by hand, like the other three machines. The 2020 twin names the static that was added;
  the 2024 one names the direction from the picture to the static. Same data (the repository's 6,000 MNIST
  digits), same 40,000 rounds of 128, same seed. Training both takes about 6 minutes on 4 cores.
- **A pass-through for each pixel.** A network this narrow can't push 784 random dots through 256 switches, so
  each pixel also passes straight through, by an amount that depends on the clock. Without it the first try at the
  2020 recipe drew only static.
- **"Come out" is judged by the handwriting machine.** For each number of stops, 100 drawings are read by the
  digits journey's network. A drawing counts if it's read as the right number and has no more ink than the most
  heavily inked of the 6,000 real digits: a picture still full of static fooled the reader on its own about 70% of
  the time.
- **The browser runs both.** `scripts/export_browser_model.py` writes `public/model/picture-2020.json` and
  `picture-2024.json` (half precision, about 2 MB each, 1.5 MB compressed). The 2020 one loads only near step 8.
  Python writes reference drawings from the same rounded weights; website tests require the same stops and every
  pixel within 0.0001, and an API test fails if the files are out of date.

What we found: with 4 or more stops both recipes draw readable numbers. With 1 or 2 stops the 2020 recipe still
shows static, because from pure static it has to name all the static at once and divides by about 0.006, which
blows up small mistakes about 150 times; the 2024 recipe's single best guess is already readable, if soft.

## What would make this a failure

- A picture or number on the page that the models didn't produce.
- Suggesting the tiny machine reads sentences, or is as good as the big ones.
- "Diffusion", "noise", "latent" or "guidance" in the main path without a plain word first. A test checks this.
- A visitor who doesn't know what to press next.
