# 05: Daily cleanup of expired sign-ups

**What to build:** A Netlify scheduled function runs once a day and deletes Pending Sign-ups older than 30 days, so teacher emails are not kept longer than needed. MongoDB's TTL index also removes them by itself; PostgreSQL relies on the function.

**Blocked by:** 01

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [x] `DeleteExpiredSignUps(now)` use case and `deleteExpired` on the repository; contract suite on in-memory, MongoDB, PostgreSQL (expired rows go, others stay).
- [x] Scheduled function (daily) with a handler test; logs only the number deleted.
- [x] `docs/agents/api-architecture.md` notes the schedule and the TTL index.

## Comments

**2026-12-19:** Built on `feat/sign-up-email-code`. `PendingSignUpRepositoryPort.deleteExpired(now)` deletes every Pending Sign-up whose `expiresAt` is at or before `now` and returns the count (in-memory; Mongo `deleteMany`; Postgres `DELETE … WHERE expires_at <= now RETURNING`, on the `expires_at` index); the contract suite checks expired go, the boundary goes, others stay, and 0 when none (in-memory, Mongo, Postgres, real Postgres). `DeleteExpiredSignUpsUseCase` (clock dependency, like the other use cases, rather than a `now` argument) logs only `info` `"expired sign-ups deleted"` with `count`. `netlify/functions/delete-expired-sign-ups.ts` exports `config = { schedule: "@daily" }` (no path or method, so no HTTP route; not wrapped by `wrapLambdaHandler`), builds the handler from `AppRuntime` and runs `invocationOptions.afterInvocation` after each run. Handler tests on MongoDB and PostgreSQL. Route-enumerating tests now treat it deliberately: `netlify-toml-redirects` names it as the only scheduled function (must be `@daily`, no path/method); the wrapper and operationId checks list it as not an API route; the Bruno drift loader skips scheduled functions and now fails on any other function file without a route instead of skipping it silently. The in-memory test MongoDB runs with `ttlMonitorEnabled=false`, because tests pin time with fixed clocks and the real-clock TTL monitor could delete fixed-date documents mid-test. Docs: `api-architecture.md` (schedule, TTL index, log event), ADR-0011 status. Also: the `sign_up_instructor` and `resend_sign_up_code` MCP descriptions name `EMAIL_NOT_SENT (503)`. Checked under `netlify dev` with `netlify functions:invoke delete-expired-sign-ups` on both stores (logs `count: 0`); `teacher-account-journey` passes on `dev:local` and `dev:local:postgres`.
