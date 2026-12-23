# Putting Glassbox online

Live since 2026-12-22: the website at <https://glassbox-ml.vercel.app>, the API at <https://glassbox-ml-api.onrender.com>.

| Part | Where | Set up by |
|---|---|---|
| Website (`apps/web`) | Vercel, Hobby plan | importing the repository, Root Directory `apps/web` |
| API (`apps/api`) | Render, free web service | [`render.yaml`](../render.yaml), as a Blueprint |

Why it is split this way: [ADR 0006](adr/0006-lessons-ship-with-the-site.md).

## 1. The API on Render

1. Open <https://dashboard.render.com/blueprint/new?repo=https://github.com/Mirshodhumber/glassbox> and sign in.
2. Keep the name `glassbox-ml-api` and press **Deploy Blueprint**.
3. When it is live, `https://glassbox-ml-api.onrender.com/api/v1/health` answers `{"status":"ok", ...}`.

If Render gives it another address, put that address in `apps/web/.env.production`.

## 2. The website on Vercel

1. Open <https://vercel.com/new> and import the repository.
2. Set **Root Directory** to `apps/web`, and leave **Include source files outside of the Root Directory** on:
   the narration in `content/` and the typed client in `packages/` live outside it.
3. Give the project a name that starts with `glassbox`. The API only answers browsers on
   `https://glassbox….vercel.app` addresses (`GLASSBOX_CORS_ORIGIN_REGEX` in `render.yaml`).
4. Deploy. No environment variables are needed: the public ones are in `apps/web/.env.production`.

## Settings used in public

| Setting | Value | Why |
|---|---|---|
| `GLASSBOX_CORS_ORIGIN_REGEX` | the site's Vercel addresses | other websites can't use the API from a browser |
| `GLASSBOX_MAX_ACTIVE_RUNS` | 2 | a tenth of a processor is shared by everyone |
| `GLASSBOX_LIVE_RUNS_PER_HOUR` | 30 | for each visitor |
| `GLASSBOX_VISITOR_HEADER` | `CF-Connecting-IP` | how visitors are told apart |
| `GLASSBOX_LIST_VISITOR_TEXT` | false | what strangers type stays off the runs list |
| `NEXT_PUBLIC_ASK` | off | the assistant needs a model key the free setup doesn't have |

To switch the assistant on later, set `ANTHROPIC_API_KEY` on Render and `NEXT_PUBLIC_ASK=on` in Vercel. Its
daily budget still applies, but it is counted in the database, so give the API a lasting one first.

## What to expect from the free plans

- The API stops after 15 minutes without visitors, and the next visit wakes it. The lessons don't wait for it.
- Run history is cleared whenever the API restarts.
- Pushing to `main` deploys both again.
