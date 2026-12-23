# Spec: Bot check on Teacher sign in, Create account and Send the code again (API)

**Status:** ready-for-agent

**Scope:** the API only (`src/`, `netlify/functions`, `docs/api/openapi.yaml`). The screens are in `../teacher-bot-check-web/spec.md`.

**Related specs:** `../sign-up-email-code/spec.md` (ADR-0011), `../sign-up-verification-switch/spec.md`, `../crawler-agent-guidance/spec.md`.

## Problem Statement

Scripts can hammer `Create account`, `Teacher sign in` and `Send the code again` with no check that a person is there. The account lockout (5 wrong passwords lock one account for 15 minutes) slows guessing against one account, and the re-send limit (one email a minute, five an hour) protects one inbox, but neither stops mass sign-ups, password spraying across many emails, or a script using our sign-up email to flood many strangers' inboxes and burn the Resend quota (100 emails a day on the free plan).

## Solution

The three routes take a Cloudflare Turnstile token in the JSON body (`cf-turnstile-response`). The server checks it with Cloudflare Siteverify before the use case runs (before any password check, account, Pending Sign-up or email), and refuses the request without a valid token. The check is on when `TURNSTILE_SECRET_KEY` is set and off when it is not, so local work, tests and CI need no Cloudflare account.

## User Stories

1. As the site owner, I want sign-up, sign-in and resend refused without a valid bot-check token, so that scripts cannot create accounts, spray passwords or send our emails.
2. As the site owner, I want the token checked on the server with Cloudflare, so that a script cannot skip the widget.
3. As the site owner, I want each token usable once, so that a captured token cannot be replayed (Cloudflare refuses a second use).
4. As the site owner, I want the check to run before any password hashing, database read or email, so that a refused bot costs almost nothing.
5. As the site owner, I want a body that breaks the request schema still answered 400 `INVALID_REQUEST_BODY` without asking Cloudflare, so that junk requests never spend a Siteverify call.
6. As a teacher whose check fails, I want a clear refusal code the screen can word, so that I know to try again.
7. As a teacher, I want a Cloudflare outage answered as "try again later" (503), not as "you are a bot", so that I am not blamed for their problem.
8. As the site owner, I want the token never logged and only Cloudflare's error codes logged, so that logs stay safe to share.
9. As a developer, I want the check off when `TURNSTILE_SECRET_KEY` is unset, so that `dev:local`, BDD and CI need no keys.
10. As a developer, I want to be able to turn it on locally with Cloudflare's test keys, so that I can try the real flow.
11. As the site owner, I want deploy previews on Cloudflare's test keys, so that previews do not share production secrets.
12. As a learner, I want joining by room code and Solo Practice untouched, so that the check never gets in the way of a class.
13. As a teacher entering a code, I want verify left without the check, so that typing my code needs nothing more (verify is already limited to 5 wrong codes and sends no email).
14. As an MCP client, I want the MCP tools unaffected, so that integrations keep working.

## Implementation Decisions

**Port (application layer)**

- New outbound port `HumanCheckPort.verify({ token, remoteIp }) → Promise<HumanCheckVerdict>`, where the verdict is `{ outcome: "passed" }`, `{ outcome: "failed", reasons }` or `{ outcome: "unavailable", reasons }`. `reasons` are Cloudflare's `error-codes` (or our own short reason), safe to log.
- New application errors: `HumanCheckFailedError` (400 `HUMAN_CHECK_FAILED`) and `HumanCheckUnavailableError` (503 `HUMAN_CHECK_UNAVAILABLE`).

**Adapters (outbound)**

- `TurnstileHumanCheck`: POST JSON to `https://challenges.cloudflare.com/turnstile/v0/siteverify` with `secret`, `response` and `remoteip`, using the global `fetch` (injectable for tests) and a 10-second timeout.
  - `success: true` → passed.
  - `success: false` → failed, except Cloudflare's `internal-error` → unavailable.
  - A network error, timeout, non-2xx answer or unreadable body → unavailable.
  - An empty token or one over 2048 characters (Cloudflare's limit) → failed without calling Cloudflare.
- `FakeHumanCheck` for tests: answers a fixed verdict and records the tokens it saw.

**Middleware (inbound)**

- `humanCheckMiddleware(humanCheck)`, a middy step that `createApiHandler` adds after `requestBodySchemaMiddleware` when the route passes `{ humanCheck }`. It reads `cf-turnstile-response` from the parsed body, removes it, and asks the port. Failed → `HumanCheckFailedError`; unavailable → `HumanCheckUnavailableError`; a missing or non-string token → failed without calling the port.
- The remote IP is the request's source IP (`requestContext.identity.sourceIp`, from Netlify's `context.ip`); omitted when empty.
- Logged at `warn`: `"human check refused"` with `outcome` and `reasons`. Never the token.
- Routes: `sign-up` (both verification modes), `sign-in`, `sign-up/resend`. Not verify, not any other route, not MCP.

**Wiring (`AppRuntime`)**

- `TURNSTILE_SECRET_KEY` (trimmed) set → `humanCheck: new TurnstileHumanCheck({ secretKey })`; unset → `humanCheck` undefined and the three routes skip the step. This holds under `netlify dev` too, so a developer can try it with Cloudflare's test secret.
- Handler tests keep passing `humanCheck` explicitly (a fake) or not at all.

**Contract**

- `docs/api/openapi.yaml`: `cf-turnstile-response` (optional string, at most 2048 characters) on `AccountCredentialsRequest`, `SignInRequest` and `SignUpResendRequest`; the three operations document 400 `HUMAN_CHECK_FAILED` and 503 `HUMAN_CHECK_UNAVAILABLE` "when the site's bot check is on". Request schemas regenerated.
- `docs/agents/api-architecture.md` env table lists `TURNSTILE_SECRET_KEY`.

## Testing Decisions

- Good tests check what a caller receives and what reaches the use case, not how the middleware is built.
- **Handler tests** (prior art: `tests/functions/instructor-accounts.test.ts`) for sign-up, sign-in and resend with `FakeHumanCheck`: a passing token reaches the use case (and the field does not); a missing token is 400 `HUMAN_CHECK_FAILED` and the fake is never called; a refused token is 400 and nothing is stored or emailed; unavailable is 503; a schema-breaking body is 400 `INVALID_REQUEST_BODY` without asking the fake; with no `humanCheck` the routes work as before. The token is not in the logs.
- **Adapter test** for `TurnstileHumanCheck` with a stubbed `fetch`: the request (URL, secret, response, remoteip), success, a failure code, `internal-error`, non-2xx, network error, timeout, an over-long token never sent.
- **AppRuntime test**: `TURNSTILE_SECRET_KEY` set builds the check; unset or blank leaves it off.
- BDD and `dev:local` keep passing with no keys.

## Out of Scope

- The screens (see the web spec).
- Bot checks on verify, Join a game, Solo Practice and MCP.
- Per-IP rate limiting in the app (Cloudflare or Netlify rules are the place for it).
- Checking Siteverify's `hostname` or `action` (the site key's hostname list already limits where tokens come from).

## Further Notes

- [Turnstile server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/): Siteverify is required, the widget alone protects nothing; tokens last 300 seconds and are single-use.
- [Cloudflare test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/): secret `1x0000000000000000000000000000000AA` always passes, `2x0000000000000000000000000000000AA` always fails.
- Tickets: `issues/01` (build), `issues/02` (turn on live, needs the owner).
