# 04: When the email cannot be sent

**What to build:** If the email service refuses or does not answer during sign-up or resend, the API answers 503 `EMAIL_NOT_SENT`, keeps the Pending Sign-up so resend can retry, and logs only "sign-up code not sent". On success the provider's message id and the send time are saved on the Pending Sign-up. Both stores.

**Blocked by:** 01

**Status:** done

**Spec:** `../spec.md`

- [x] Handler tests with a failing fake email sender: 503, Pending Sign-up still stored, resend works after the service recovers.
- [x] Message id and last send time saved; contract suite checks the fields on in-memory, MongoDB, PostgreSQL.
- [x] Log lines carry no email, code or password (test with a capturing logger).

## Comments

**2026-12-19:** Built on `feat/sign-up-email-code`. `domainErrorMiddleware` maps `EmailDeliveryFailedError` to 503 `EMAIL_NOT_SENT`; its subclass `EmailNotConfiguredError` (a deployed site with no `EMAIL_PROVIDER`) answers the same 503 (decision: fail closed, documented in `openapi.yaml`'s `EmailNotSentError`, ADR-0011 and `api-architecture.md`; its message says email is not configured). `SignUpCodeEmail.send` wraps the send for both use cases: on failure it logs `warn` `"sign-up code not sent"` with only `errorCode` and rethrows, so `recordSent` and the update never run: the Pending Sign-up stays (with sign-up's new password, saved before the send) and the failed send uses none of the one-a-minute / five-an-hour limit; resend works at once when the service recovers. Success already stored the message id and send time (ticket 01 columns; no migration); the contract suite now also checks `lastSentAt` (in-memory, Mongo, Postgres, real Postgres). Handler tests: sign-up 503, resend 503, recovery, five failed resends do not use the limit, unconfigured sender 503, capturing-logger check. No BDD scenario: the dev outbox sender cannot be made to fail without a workaround. `teacher-account-journey` passes on `dev:local` and `dev:local:postgres`. Not done: the MCP tool descriptions do not mention `EMAIL_NOT_SENT`.
