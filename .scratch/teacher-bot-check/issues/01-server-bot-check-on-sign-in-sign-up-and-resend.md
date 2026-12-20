# 01: Server bot check on sign-in, sign-up and resend

**What to build:** `sign-up`, `sign-in` and `sign-up/resend` take a Cloudflare Turnstile token in `cf-turnstile-response` and check it with Siteverify before the use case runs. No token or a refused token is 400 `HUMAN_CHECK_FAILED`; Cloudflare unreachable is 503 `HUMAN_CHECK_UNAVAILABLE`. On when `TURNSTILE_SECRET_KEY` is set, off otherwise.

**Blocked by:** None (can start immediately)

**Status:** done (branch feat/turnstile-bot-check)

**Spec:** `../spec.md`

- [x] `HumanCheckPort`, `HumanCheckFailedError`, `HumanCheckUnavailableError`.
- [x] `TurnstileHumanCheck` (fetch, 10 s timeout, 2048-character limit) and `FakeHumanCheck`; adapter tests with a stubbed fetch.
- [x] `humanCheckMiddleware` after the schema step, removing the field; wired on the three routes only; handler tests for pass, missing, refused, unavailable, bad body, and off.
- [x] `AppRuntime` builds the check from `TURNSTILE_SECRET_KEY`; test for set, unset and blank.
- [x] `openapi.yaml` documents the field and both refusals; request schemas regenerated; env table lists the key.
- [x] Unit tests, lint, typecheck green; BDD teacher journey still passes on `dev:local` with no keys.
