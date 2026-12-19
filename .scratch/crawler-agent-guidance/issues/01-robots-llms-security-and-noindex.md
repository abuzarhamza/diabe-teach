# 01: robots.txt, llms.txt, security.txt and noindex for private pages and the API

**What to build:** The site serves `/robots.txt` (disallows only `/api/` and `/mcp`), `/llms.txt` (what the site is, that writes need tokens, advice on what agents must not do, the API contract link) and `/.well-known/security.txt` (Contact, Expires, Canonical). Every API and MCP response carries `X-Robots-Tag: noindex` from code; private app pages (`/sessions/*`, `/setup`, `/packs`, `/packs/*`, `/verify-email`) carry `X-Robots-Tag: noindex` from `netlify.toml` and a robots meta tag from the router; `/login` stays indexable.

**Blocked by:** None (can start immediately). Needs from the user: the security contact (email address or GitHub security advisory URL).

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] `web/public/robots.txt`, `web/public/llms.txt`, `web/public/.well-known/security.txt`; `.well-known` lands in `web/dist`; a test checks their content (exactly the two disallows, no AI user-agent groups, never `Disallow: /`; forbidden actions and contract link; Contact, future Expires, Canonical).
- [ ] `X-Robots-Tag: noindex` on every function response (shared builder, `health`, `mcp`), asserted in handler tests.
- [ ] `netlify.toml` `[[headers]]` for the private paths; the router sets the robots meta tag on private routes and not on `/login` (screen test).
- [ ] Under `npm run dev:local:web`: the three files are served as files and the function header is present.
- [ ] On a deploy preview, with curl: headers on `/robots.txt`, `/llms.txt`, `/.well-known/security.txt`, `/api/health`, `/mcp`, `/sessions/x`, `/login` as specified; record whether the private-path header survives the SPA fallback.
- [ ] `docs/agents/api-architecture.md` notes the header and the files.
