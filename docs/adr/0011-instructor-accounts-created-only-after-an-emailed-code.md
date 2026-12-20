# ADR-0011: Instructor Accounts Are Created Only After an Emailed Code

- **Date:** 2026-12-19
- **Status:** Accepted. Sign-up and verify (sign-up-email-code ticket 01), wrong-try limits and expiry (02) and re-send (03), the email-failure answer (04) and the daily cleanup of expired sign-ups (05, a Netlify scheduled function) are built. Not deployed until the web "Enter your code" screen exists.
- **Related:** ADR-0007 (Instructor Accounts and the Account Token; this extends it), ADR-0010 (both stores), ADR-0002 (hexagonal layers)
- **Spec:** `.scratch/sign-up-email-code/spec.md` (grilling decisions of 2026-12-19)

## Context

ADR-0007 let anyone create an Instructor Account with any email and signed them straight in. Nothing proved the person could read mail at that address, and each email allows one account, so a stranger could take a real teacher's email for good.

## Decision

- Sign-up (`POST /api/v1/accounts/sign-up`) no longer creates an Instructor Account. It stores a **Pending Sign-up** (email, argon2id password hash, scrambled 8-character code) and emails the code; it answers 202 `{ status: "code-sent", resendAfterSec }` and issues no Account Token. An email that already has an Instructor Account answers 409 `EMAIL_ALREADY_REGISTERED` and no email is sent.
- Verify (`POST /api/v1/accounts/sign-up/verify`, email + code) with the right code creates the Instructor Account with the stored password hash, deletes the Pending Sign-up and returns the Account Token (the response sign-up gave before). A wrong code answers 400 `SIGN_UP_CODE_WRONG` with `triesLeft`; no Pending Sign-up answers 404 `SIGN_UP_NOT_FOUND`. If the account insert hits the unique email (a race), the Pending Sign-up is deleted and the answer is 409.
- Resend (`POST /api/v1/accounts/sign-up/resend`, email) decrypts and emails the same code again: 202 `{ status: "code-sent", resendAfterSec }`. Emails of the code (sign-up's included) are limited to one a minute and five in any rolling hour per email: resend then answers 429 `RESEND_TOO_SOON` with `retryAfterSec`, and signing up again answers 202 without sending. No waiting Pending Sign-up (or an expired one) answers 404 `SIGN_UP_NOT_FOUND`. The 30-day expiry never moves.
- When the email service refuses or does not answer, sign-up and resend answer 503 `EMAIL_NOT_SENT`. The Pending Sign-up is kept (sign-up's new password included) and no send is recorded, so a failed send uses none of the limit and resend works as soon as the service recovers. A deployed site with no email provider (`EmailNotConfiguredError`) answers the same 503 (fail closed). A successful send stores the provider's message id and the send time on the Pending Sign-up.
- The code is 8 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (capital letters and digits without 0, O, 1 and I, the Room Code alphabet; 32^8, about 1.1 trillion codes), each picked by a cryptographically secure source behind a port (`SignUpCodeSourcePort`). A typed code is read in any case, ignoring spaces and dashes. (First built as 8 digits; changed to letters and digits on 2026-12-19 at the owner's request.) It is stored only as an HMAC-SHA-256 with `SIGN_UP_CODE_SECRET` (compared in constant time) plus an AES-256-GCM ciphertext under a key derived from the same secret (HKDF-SHA-256), so a re-send can email the same code. The secret is never in the database: a database leak reveals no working code, and losing the secret only invalidates unfinished sign-ups.
- Pending Sign-ups live in both stores behind `PendingSignUpRepositoryPort` (ADR-0010): the Postgres table `pending_sign_ups` (email primary key, plain columns, `sent_at timestamptz[]`, an index on `expires_at`) and the MongoDB collection `pending_sign_ups` (unique `email`, TTL index on `expiresAt`). A daily Netlify scheduled function deletes expired Pending Sign-ups on either store (PostgreSQL relies on it; MongoDB's TTL index also removes them). Saves are guarded by a `version` number, like Game Sessions.
- Every Instructor Account is therefore verified by the time it exists. Accounts made before this change need nothing, and the rest of the API needs no "verified" checks. Sign-in is unchanged: an email with only a Pending Sign-up is an unknown account.
- `SIGN_UP_CODE_SECRET` comes from the environment, else `auth.sign_up_code_secret` in `.env.dev.yaml`. Under `netlify dev` with neither, a fixed, public dev-only secret is used so local work and BDD need no setup. A deployed site without it fails closed: sign-up, verify and resend answer 500 and log that the secret is missing, and no other route is affected.
- (2026-12-19) The email's content (subject, text, HTML) comes from an injected `SignUpCodeEmailTemplatePort` (`render({ code, validForDays })`), passed to sign-up and resend next to the email sender; `AppRuntime` builds the default template once (sign-up-code-email-template ticket 01).

## Consequences

- Creating an account takes two requests; clients must show an "Enter your code" step. The live web app expects sign-up to sign the teacher in, so this must not be deployed before that screen exists.
- One email per sign-up spends the email quota (Resend's free tier is 100 a day); re-sends are limited in ticket 03.
- Logs carry `"sign-up code sent"` with the message id, `"sign-up code not sent"` with only the error code, and `"sign-up verified"` with the new `accountId`, never the email, code or password.
