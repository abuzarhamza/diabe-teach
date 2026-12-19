# 01: robots.txt, llms.txt and security.txt in the web app

**What to build:** The live site answers `/robots.txt` (skip `/api/` and `/mcp` only), `/llms.txt` (what Concept Chain is, that writes need tokens, advice on what agents must not do, the API contract link) and `/.well-known/security.txt` (GitHub private vulnerability report link, Expires under a year ahead, Canonical) as real files.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] The three files are in the web app's public folder and land in the build output (including `.well-known`).
- [ ] A test checks: exactly the two disallows, no AI user-agent group, no `Disallow: /`; `llms.txt` advice and contract link; `security.txt` Contact, future Expires, Canonical.
- [ ] Under `npm run dev:local:web` all three answer 200 as files, not `index.html`.
