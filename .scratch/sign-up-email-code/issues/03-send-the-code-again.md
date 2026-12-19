# 03: Send the code again

**What to build:** `POST /api/v1/accounts/sign-up/resend` emails the same code again (decrypted from the stored ciphertext), at most once a minute and five times an hour per email: 202 `{ status: "code-sent", resendAfterSec }`, 429 `RESEND_TOO_SOON` with `retryAfterSec`, 404 `SIGN_UP_NOT_FOUND`. Sign-up again (ticket 02) uses the same limit. Both stores.

**Blocked by:** 01

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain `canSend` with the fixed Clock: refused at 59 s, allowed at 60 s, refused on the sixth send within an hour, allowed after the window.
- [ ] `ResendSignUpCode` use case and route; the 30-day expiry does not change.
- [ ] Handler tests for 202 / 429 / 404; the email sent holds the same code as the first one.
- [ ] Bruno and MCP parity for the route.
