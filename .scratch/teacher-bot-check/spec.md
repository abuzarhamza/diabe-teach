# Spec: Bot check on Teacher sign in and Create account

**Status:** ready-for-agent

**Related specs:** `../crawler-agent-guidance/spec.md`, `../teacher-email-verification/spec.md`.

## Problem Statement

Scripts can hammer `Create account` and `Teacher sign in` with no check that a person is there. The per-account lockout (5 wrong passwords lock the account for 15 minutes) slows guessing against one account, but it does not stop mass sign-ups or password spraying across many emails.

## Solution

`Teacher sign in` and `Create account` show a Cloudflare Turnstile widget (free, usually invisible to people). The server verifies the widget's token with Cloudflare before it checks the password or creates the Instructor Account, and refuses the request without a valid token. Joining a game and Solo Practice are unchanged.

## User Stories

1. As a teacher, I want the bot check to be invisible most of the time, so that signing in stays quick.
2. As a teacher whose bot check fails, I want a clear message and a retry, so that I can still get in.
3. As the site owner, I want sign-up and sign-in refused without a valid bot-check token, so that scripts cannot create accounts or spray passwords.
4. As the site owner, I want the check verified on the server, so that a script cannot skip the widget.
5. As the site owner, I want each token usable once, so that a captured token cannot be replayed.
6. As a developer, I want the check off in local development and tests unless configured, so that `dev:local`, BDD and CI need no Cloudflare keys.
7. As the site owner, I want deploy previews on Cloudflare's test keys, so that previews do not share production secrets.
8. As a learner, I want joining by room code and Solo Practice untouched, so that the check never gets in the way of a class.
9. As an MCP client, I want the MCP tools unaffected, so that integrations keep working (they never create accounts).

## Implementation Decisions

- New outbound port `HumanCheckPort.verify(token, remoteIp)`. Adapters: `TurnstileHumanCheck` (POST to Cloudflare Siteverify with `TURNSTILE_SECRET_KEY`, remote IP from the request) and an always-pass fake for tests.
- A middy middleware on the `sign-up` and `sign-in` routes only, placed before the use case: reads `cf-turnstile-response` from the JSON body, refuses with 400 `HUMAN_CHECK_FAILED` when missing or rejected. The field is removed before the body reaches the use case.
- Enforced when `TURNSTILE_SECRET_KEY` is set. Off under `netlify dev` and tests when it is unset (the same guard pattern as `DEV_DISABLE_API_KEY`).
- Web (ADR-0008): Turnstile script loading lives in `web/src/api/`; `LoginPage` renders the widget from `VITE_TURNSTILE_SITE_KEY` (a public value, unlike `VITE_API_KEY`), sends the token, resets the widget after a failed attempt, and renders nothing when no site key is set. `ErrorBanner` words `HUMAN_CHECK_FAILED` plainly.
- `docs/api/openapi.yaml` documents the body field and the 400 answer; the env table in `docs/agents/api-architecture.md` lists both keys.

## Testing Decisions

- Handler tests (`tests/functions/instructor-accounts.test.ts` style) with the fake check: pass, missing token, rejected token, and "not configured" (no check).
- Adapter test for `TurnstileHumanCheck` against a stubbed Siteverify (success, failure codes, network error refuses).
- Web screen tests with the widget stubbed: token sent, widget reset on failure, nothing rendered without a site key.
- BDD and `dev:local` keep passing with no keys.

## Out of Scope

- Bot checks on `Join a game` and `Start Solo Practice`.
- Per-IP rate limiting in the app (Cloudflare rate limiting rules on the proxy are the place for it).

## Further Notes

- [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/plans) is free for up to 20 widgets; [server-side Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/index.md) is required, the widget alone protects nothing, and tokens are single-use.
- Tickets: `issues/01` (build), `issues/02` (turn on, needs the user).
