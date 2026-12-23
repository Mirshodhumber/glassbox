# Glassbox redesign: take the cover off

Date: 22 December 2026. Status: approved 23 December 2026.

## What was asked

- No generic AI look.
- Easy for people outside tech, with real depth behind it.
- A real experience of how a mini ChatGPT works.
- A box you can truly see into, like the name says.

## What is wrong today

| Problem on the live site | Why it hurts |
|---|---|
| Black page, purple glow, identical rounded cards, small label above every heading, an arrow on every button | These are the most common signs of a generated page |
| The home page opens with "linear regression", "gradient descent", "SSE" and a tech-stack table | A beginner is lost before touching anything |
| The language model, the part people care about, is the third of three cards and four pages deep | Most visitors will never reach it |
| The engine page shows 16 parts, 64-number strips, formulas and gauges at once | Nothing says what to look at first |
| Running it needs the server, which sleeps | The first try can take about a minute |

## What the research says

| Finding | Source | What we do with it |
|---|---|---|
| 90 beginners used an interactive tool, a blog post or a video. The tool group scored highest on a quiz (73.3% correct); the differences were statistically significant | [Cho et al., CHI 2026](https://poloclub.github.io/papers/26-chi-transformer-explainer.pdf) | Interactive first, text second |
| Beginners rated guided steps, one continuous flow picture and using their own text the most helpful features | same | One picture that never changes place, ten guided steps, and your own sentence at any point |
| Before guided steps were added, some people did not know what to look at first | same | One idea and one action per step |
| The part with nothing to interact with was understood least | same | Every step has something to do |
| Video viewers felt they understood but scored lower. Several asked for small quizzes | same | You guess before the machine does |
| Even the best tool only scored about 3 out of 5 for clarity | same | There is room to be much simpler |
| Learning is better in segments (56 studies, small to medium effect) | [Rey et al., 2019](https://doi.org/10.1007/s10648-018-9456-4) | Short steps, at the reader's pace |
| A slide-like layout helped comprehension; linking words to the picture raised engagement (180 people) | [Zhi et al., 2019](https://diglib.eg.org/handle/10.1111/cgf13719) | Step layout; the same colour for the same idea in text and picture |
| Great machine explainers show the whole machine, then add one part at a time and hide the rest | [Ciechanowski, engine](https://ciechanow.ski/internal-combustion-engine/) | Same order here |

Limits: the main study measured learning straight after one session, and its authors built the tool they tested. The studies are about similar tools, not this one. Only testing with real visitors will prove this design.

## The idea

A black box becomes a glass box. The visitor sees a sentence with the last word missing and guesses it. Then the cover comes off, and the same sentence stays in the same place while each step opens one more part of the machine.

### The ten steps

| Step | What you do | What is really computed |
|---|---|---|
| 1. What comes next? | Type your guess | Nothing yet; the box is covered |
| 2. It gives every word a chance | Compare your guess with the machine's | The chances for all 1,024 pieces, and for your word |
| 3. It cuts words into pieces | Type any word and watch it split | The model's own word splitter |
| 4. Every piece becomes 64 numbers | Tap a word to see its closest matches, all in the same light-to-dark order, so likeness is visible | The learned table; closeness between rows |
| 5. It looks back | Tap a word to cover it; the guess changes | The model runs again without being able to look at that word |
| 6. It makes up its mind | Step through five moments | The model's final scoring applied after each part |
| 7. It picks one | Turn a dial from careful to wild | A real random draw from the chances |
| 8. Then it does it all again | Watch it write a story, tap any word to see what else it could have said, and change it | The whole model, once per piece |
| 9. How it learned | Drag from no practice to 6,000 rounds | Saved samples from the real training run |
| 10. How ChatGPT is different | See the two sizes to scale | 168,576 numbers against GPT-3's 175 billion |

"See the real numbers" sits under every step: ids, the 64 values, all eight looks, the formula and a link to the code. Beginners can ignore it. Engineers and interviewers can check everything.

## How it looks

- **Colours come from glass.** Thick glass is green at the edge, so the page is glass green with a bottle-green ink. Two colours carry meaning everywhere: **yellow** is the word being worked on or chosen, **raspberry** is looking back.
- **Letters come from early reading books.** The words the machine reads are set in Besley, a sturdy schoolbook face. Everything else is Atkinson Hyperlegible Next, drawn to be easy to read.
- **One bold moment.** The cover lifts once. Everything else moves only when you do something. At night the same glass goes deep green, never black.
- No gradients, no glow, no card grid, no labels in capitals, no decorative icons.

## How it is built

- **The model runs in the visitor's browser.** It is 168,576 numbers, about 450 KB. The browser version was compared with the Python one on four texts: same pieces, same writing, chances within 0.03 percentage points. No server, no waiting, works on a phone.
- Python still trains the model. A test will compare the two on every change.
- The API stays for live training, recorded runs and the other two machines.

## Order of work

1. **The tour** becomes the home page, with the model in the browser and a test against Python.
2. **The new look everywhere**: digits and house prices restyled as "other machines", with the same plain-words pass.
3. **The engineer's side**: runs, how it is built and the code, one clear link away.
4. **Test with five people outside tech**, fix what confuses them, repeat.

## What would make this a failure

- A number or animation the model did not produce.
- Suggesting this tiny model understands, or is as good as ChatGPT.
- A word like "token", "embedding" or "attention" in the main path without a plain word first.
- A visitor who does not know what to press next.
