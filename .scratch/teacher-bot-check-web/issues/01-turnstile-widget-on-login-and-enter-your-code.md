# 01: Turnstile widget on Login and "Enter your code"

**What to build:** With `VITE_TURNSTILE_SITE_KEY` set, the Login and "Enter your code" screens show Cloudflare's widget and send its token with sign-in, Create account and Send the code again; the two refusals read in plain words. Without the key, nothing changes.

**Blocked by:** `../../teacher-bot-check/issues/01`

**Status:** done (branch feat/turnstile-bot-check)

**Spec:** `../spec.md`

- [x] `web/src/api/turnstile.ts` loads the script once and renders a widget.
- [x] `useHumanCheck` / widget in `features/shared`.
- [x] Token sent on the three sends, field omitted without a site key, widget reset after a refusal, "wait a moment" before a token.
- [x] `HUMAN_CHECK_FAILED` / `HUMAN_CHECK_UNAVAILABLE` sentences.
- [x] Screen and domain tests; web lint, typecheck and tests green.
