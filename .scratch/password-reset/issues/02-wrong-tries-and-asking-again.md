# 02: Wrong tries, expiry and asking again

**What to build:** Five wrong codes end a Password Reset, so a later confirm answers 404 `RESET_NOT_FOUND`. Asking again sends a new code (the old one stops working) and resets the tries and the 5 days. Sends are limited to one a minute and five an hour per email; a request over the limit answers the same 202 and sends nothing (no 429: it would reveal which emails have accounts). A failed send answers 503 `EMAIL_NOT_SENT`, keeps the reset and doesn't count the send.

**Blocked by:** 01

**Status:** done (2026-12-23, `feat/password-reset`)

**Spec:** `../spec.md`

- [x] Domain `canSend` and `renew`, with tests at 59 s and 60 s, the sixth send in an hour, and the old code refused after a renew.
- [x] Handler tests:
  - 400 `RESET_CODE_WRONG` with `triesLeft` counting down;
  - after the fifth wrong code, 404;
  - after 5 days, 404;
  - a request within a minute: the same 202, nothing sent; a sixth in an hour: nothing sent;
  - 503 `EMAIL_NOT_SENT` (the unknown-email path never gives 503).
- [x] A bad new password answers 400 and uses no try.
- [x] BDD scenarios for a wrong code and for asking again, on `dev:local`.
