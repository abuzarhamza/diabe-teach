# 03: Send the code again

**What to build:** `POST /api/v1/accounts/sign-up/resend` emails the same code again (decrypted from the stored ciphertext), at most once a minute and five times an hour per email: 202 `{ status: "code-sent", resendAfterSec }`, 429 `RESEND_TOO_SOON` with `retryAfterSec`, 404 `SIGN_UP_NOT_FOUND`. Sign-up again (ticket 02) uses the same limit. Both stores.

**Blocked by:** 01

**Status:** done

**Spec:** `../spec.md`

- [x] Domain `canSend` with the fixed Clock: refused at 59 s, allowed at 60 s, refused on the sixth send within an hour, allowed after the window.
- [x] `ResendSignUpCode` use case and route; the 30-day expiry does not change.
- [x] Handler tests for 202 / 429 / 404; the email sent holds the same code as the first one.
- [x] Bruno and MCP parity for the route.

## Comments

**2026-12-19:** Built on `feat/sign-up-email-code`. Domain `canSend(now)` answers `{ allowed: true }` or `{ allowed: false, retryAfterSec }`: refused within 60 s of the last email, or when five went out in the rolling hour (wait until the oldest of those five is an hour old); `recordSent` keeps only the last hour's send times; `resendAfterSec` now counts both limits; the expiry never moves. `ResendSignUpCodeUseCase` + `POST /api/v1/accounts/sign-up/resend` (`netlify/functions/resend-sign-up-code.ts`): 202 `{ status, resendAfterSec }`, 429 `RESEND_TOO_SOON` (`ResendTooSoonError`, `details.retryAfterSec`), 404 `SIGN_UP_NOT_FOUND` (none; an expired one is also deleted, as verify does). `StartSignUp` applies the same limit: refused means 202 without emailing (the new password is still stored). No migration: ticket 01's `sent_at` / `last_sent_at` columns and Mongo fields already hold the send times. Contract: `x-implemented: false` removed (request schemas regenerate unchanged); parity/Bruno/response tests now count 26 operations, 27 routes, 27 MCP tools (`resend_sign_up_code`); Bruno `05-resend-sign-up-code.bru` (in the top-to-bottom chain it runs after verify, so it accepts 202/404/429). ADR-0011 and `api-architecture.md` updated. Deviation: ticket 02's BDD scenario "signing up again re-sends the same code" now expects no new email within the minute (the handler test advances 3 days to check the re-send). BDD: the resend scenario waits the minute in real time (~60 s); `teacher-account-journey` passes on `dev:local` and `dev:local:postgres`. Not done: a `Retry-After` header on 429, and `EMAIL_NOT_SENT` (still 500, ticket 04).
