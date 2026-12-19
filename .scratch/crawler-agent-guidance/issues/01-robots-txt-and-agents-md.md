# 01: robots.txt, agents.md and noindex on the API

**What to build:** The site serves `/robots.txt` and `/agents.md` at its root, and every `/api/*` response carries `X-Robots-Tag: noindex`. Search engines index the sign-in page and skip private and API paths; AI agents read what the site is and what they must not do (create accounts, sessions or packs, or submit forms for people), with a pointer to the public API contract.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] `/robots.txt` allows `/` and `/login`, disallows `/api/`, `/sessions/`, `/setup`, `/packs/new`; served from `web/public/`.
- [ ] `/agents.md` describes the site in plain words, says every write needs a token, forbids agents creating accounts, sessions or packs, and links the API contract.
- [ ] `netlify.toml` sets `X-Robots-Tag: noindex` on `/api/*`; the SPA fallback does not swallow `/robots.txt` or `/agents.md`.
- [ ] A test checks the three rules; checked under `npm run dev:local:web` (both files 200 with the right content type, the header on `/api/health`).
