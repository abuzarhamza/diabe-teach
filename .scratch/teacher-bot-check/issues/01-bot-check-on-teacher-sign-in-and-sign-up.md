# 01: Bot check on Teacher sign in and Create account

**What to build:** `Teacher sign in` and `Create account` show a Cloudflare Turnstile widget, send its token with the request, and the server verifies it with Cloudflare Siteverify before checking the password or creating the Instructor Account. Without a valid token the request is refused with 400 `HUMAN_CHECK_FAILED` and the form says so in plain words with a retry. Enforced when `TURNSTILE_SECRET_KEY` is set; off in `netlify dev` and tests otherwise. Joining a game and Solo Practice are unchanged.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Outbound `HumanCheckPort` with a `TurnstileHumanCheck` adapter (single-use tokens, remote IP passed) and an always-pass fake.
- [ ] A middy middleware on `sign-up` and `sign-in` only reads `cf-turnstile-response` from the body and refuses before the use case; handler tests cover pass, missing, invalid and "not configured".
- [ ] `openapi.yaml` documents the body field and the 400 `HUMAN_CHECK_FAILED` answer.
- [ ] `LoginPage` renders the widget from `VITE_TURNSTILE_SITE_KEY` (nothing when unset), sends the token, and resets the widget after a failed attempt; screen tests with the widget stubbed.
- [ ] `docs/agents/api-architecture.md` env table lists `TURNSTILE_SECRET_KEY` and `VITE_TURNSTILE_SITE_KEY`; BDD and `dev:local` keep passing with no keys.
