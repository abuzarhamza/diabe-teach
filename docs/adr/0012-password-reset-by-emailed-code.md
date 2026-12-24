# ADR-0012: Forgotten Passwords Are Reset by an Emailed Code

- **Date:** 2026-12-23
- **Status:** Accepted. API (both stores), MCP tools, daily cleanup and the web "Reset your password" screen are built. Live once production has email and `SIGN_UP_CODE_SECRET` set and the `password_resets` migration applied.
- **Related:** ADR-0007 (Instructor Accounts and the Account Token), ADR-0011 (the emailed sign-up code this reuses), ADR-0010 (both stores)
- **Spec:** `.scratch/password-reset/spec.md`, `.scratch/password-reset-web/spec.md`

## Context

A teacher who forgot their password had no way back into their Instructor Account: sign-in refused, five tries locked it for 15 minutes, and their Curriculum Packs and Game Sessions are tied to that account. The site owner hit this on production on 2026-12-23.

## Decision

- `POST /api/v1/accounts/password-reset` (email) stores a **Password Reset** for an email that has an Instructor Account and emails an 8-character code (the sign-up code alphabet and source). The answer is **always** 202 `{ status: "reset-requested", resendAfterSec: 60 }`: for unknown emails, and also when the send limit (one a minute, five an hour per email) quietly skips the email, so the route never reveals who has an account. Asking again sends a **new** code; the old one stops working. The bot check guards it, since it sends email.
- `POST /api/v1/accounts/password-reset/confirm` (email, code, newPassword) with the right code hashes the new password (argon2id), clears the sign-in counters and lock, records `passwordChangedAt`, deletes the Password Reset, emails a "password changed" notice (best effort: a failure is logged, not returned) and answers 200 with the sign-in response. A wrong code answers 400 `RESET_CODE_WRONG` with `triesLeft`; the fifth ends it; none (or expired, or ended, or unknown email) answers 404 `RESET_NOT_FOUND`. A new password the rules refuse answers 400 and uses no try. No bot check: the emailed code is the proof, as for sign-up verify.
- A code works for **5 days** (the owner's choice; 8 characters from 32 with five tries per code and at most five codes an hour leave guessing hopeless).
- Codes are stored only as an HMAC-SHA-256 under a key derived from `SIGN_UP_CODE_SECRET` by HKDF with its own label, so a sign-up code hash never works as a reset code. No ciphertext: nothing is ever re-sent.
- Reset needs email and `SIGN_UP_CODE_SECRET` whatever `SIGN_UP_EMAIL_VERIFICATION` says. Without them `AppRuntime` provides no reset services and both routes answer 503 `PASSWORD_RESET_UNAVAILABLE`, checked before any lookup.
- Password Resets live in both stores behind `PasswordResetRepositoryPort`: the Postgres table `password_resets` (email primary key, `account_id`, plain columns, index on `expires_at`; no foreign key, like `pending_sign_ups`) and the MongoDB collection `password_resets` (unique `email`, TTL on `expiresAt`). Saves are version-guarded. The daily cleanup also deletes expired Password Resets. `instructor_accounts` gains `password_changed_at`.

## Consequences

- Teachers can recover their account without anyone touching the database.
- Account Tokens are stateless for 12 hours, so a reset does not sign out other devices. `passwordChangedAt` is stored so a later change can refuse tokens issued before it.
- An email-service outage makes the request answer 503 `EMAIL_NOT_SENT` for known emails only: an enumeration signal limited to outages, accepted (sign-up's 409 already reveals registered emails).
