# Spec: Reset a forgotten password by emailed code (API, MongoDB and PostgreSQL)

**Status:** done (built 2026-12-23 on `feat/password-reset`; ticket 04 needs the owner)

**Scope:** the API only. Both stores stay supported (ADR-0010). The React screens are `../password-reset-web/spec.md`. Builds on the email port and adapters (`../transactional-email/`), the code scrambling from `../sign-up-email-code/` (ADR-0011) and the bot check (`../teacher-bot-check/`).

**Source:** 2026-12-23. The site owner forgot their password on production and got "Wrong email or password." with no way back in.

## Problem Statement

A teacher who forgets their password has no way back into their Instructor Account. Sign-in answers "Wrong email or password", five tries lock the account for 15 minutes, and nothing else exists. Their Curriculum Packs and Game Session history are tied to that account, so creating a new one under another email loses them. The only fix today is someone with database access editing the row.

## Solution

Two new routes, in the same shape as the sign-up code:

1. **Request a reset:** `POST /api/v1/accounts/password-reset` with an email. If an Instructor Account has that email, the API stores a **Password Reset** (a scrambled 8-character code, valid for 5 days) and emails the code. The answer is always the same 202, whether or not the account exists, so this route reveals nothing.
2. **Confirm the reset:** `POST /api/v1/accounts/password-reset/confirm` with the email, the code and a new password. The right code sets the new password, clears any sign-in lock, deletes the Password Reset, emails a "your password was changed" notice and signs the teacher in (the sign-in response).

Five wrong codes end the Password Reset. Asking again sends a new code that replaces the old one, at most once a minute and five times an hour per email; a request over that limit gets the same 202 with nothing sent.

## User Stories

1. As a teacher who forgot my password, I want to ask for a reset with my email, so that I can get back into my account.
2. As a teacher, I want an 8-character code emailed to me (the same kind as the sign-up code), so that I can type it on any device.
3. As a teacher, I want to choose my new password together with the code, so that it takes one step.
4. As a teacher, I want to be signed in as soon as the new password is set, so that there is no extra sign-in.
5. As a teacher who typed a wrong code, I want to be told how many tries are left, so that I can check the email again.
6. As a teacher whose code expired or ran out of tries, I want to ask for a new one, so that I am not stuck.
7. As a teacher whose email was slow, I want to ask again, so that a new code arrives. Only the newest code works.
8. As a teacher who asks too often, I want to be told how long to wait.
9. As a teacher locked out by five wrong passwords, I want a successful reset to lift the lock, so that I do not wait 15 minutes.
10. As a teacher, I want an email telling me my password was changed, so that I notice if it was not me.
11. As a teacher, I want the reset to keep my account id, Curriculum Packs and Game Sessions, so that nothing is lost.
12. As the site owner, I want the request to answer the same for known and unknown emails, so that it cannot be used to find out who has an account.
13. As the site owner, I want only a scrambled code stored, with a secret not in the database, so that a database leak reveals no working codes.
14. As the site owner, I want a 5-day life and five tries, so that the code cannot be guessed and a teacher who reads mail late can still use it.
15. As the site owner, I want sends limited to one a minute and five an hour per email, and the bot check on both routes, so that nobody can burn the free email quota or flood a teacher's inbox.
16. As the site owner, I want the new password to follow the same rules as sign-up, so that a reset never weakens an account.
17. As the site owner, I want resets to answer clearly that they are unavailable when the site has no email configured, so that nobody waits for an email that never comes.
18. As the site owner, I want expired Password Resets removed by the daily cleanup, so that no stale data is kept.
19. As the site owner, I want the same behaviour on MongoDB and PostgreSQL.
20. As the site owner, I want codes, emails and passwords never logged.
21. As a developer, I want the code written to the local outbox under `netlify dev`, so that BDD can reset a password with no email account.

## Implementation Decisions

**Domain**

- New aggregate **Password Reset** (glossary entry), one per Instructor Account. Its fields are:
  - `accountId` and `email`;
  - `codeHash`;
  - `wrongTries`;
  - `sentAt[]` (send times in the last hour) and `lastSentAt`;
  - `lastMessageId`;
  - `createdAt`;
  - `expiresAt` (5 days from the latest code).
- The rules take their time from the Clock:
  - `start(account, now)` makes the Password Reset and its raw code. The raw code is returned once and never stored.
  - `renew(now)` makes a new code and resets the wrong tries and the 5 days. It keeps the send history, so the rate limit holds.
  - `confirm(code, now)`:
    - an expired reset gives not-found;
    - a wrong code adds a try and reports the tries left;
    - the fifth wrong code ends the reset;
    - the right code allows the change.
  - `canSend(now)` refuses within 60 seconds of the last send, or after 5 sends in the last hour, and gives the seconds to wait.
- **Code:** reuse the sign-up code type, so it has 8 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, comes from `SignUpCodeSourcePort`, and is read in any case, ignoring spaces and dashes.
- **Scrambling:** HMAC-SHA-256 with a key derived by HKDF from `SIGN_UP_CODE_SECRET` under its own label (`"password-reset"`), so the two kinds of code can never stand in for each other. There is no new secret, and no ciphertext, because asking again makes a new code rather than re-sending the old one. Generalise the existing `HmacAesSignUpCodeCipher` with a label, or add a small `HmacPasswordResetCodeCipher`, whichever keeps the port simple.
- `InstructorAccount.changePassword(newHash, now)` replaces the hash, clears `failedSignInCount` and `lockedUntil`, and sets a new `passwordChangedAt`.

**Use cases**

- `RequestPasswordReset(email)`:
  - It looks up the Instructor Account. With **no account**, or an email that only has a Pending Sign-up, it sends nothing and answers the same 202.
  - With an account, it starts or renews the Password Reset. Then:
    - if `canSend` allows, it sends the code;
    - if `canSend` refuses, it answers 429 `RESET_TOO_SOON` with `retryAfterSec`.
  - The 429 can only happen for an email that was just used. It shows nothing that the 202 doesn't, because a stranger's first request is never refused.
  - **Send failure:** it keeps the Password Reset (without counting the send) and answers 503 `EMAIL_NOT_SENT`. The unknown-email path never answers 503.
- `ConfirmPasswordReset(email, code, newPassword)`:
  - checks the password policy first (400, with no try used);
  - then the code;
  - on the right code: hashes the new password (argon2id), runs `account.changePassword`, saves the account (version-guarded) and deletes the Password Reset;
  - sends the "password changed" notice (best effort: a failure is logged, not returned);
  - issues the Account Token.
- `DeleteExpiredSignUps` (the daily scheduled function) also deletes expired Password Resets. Either rename the use case to `DeleteExpiredAccountCodes`, or add a second use case called from the same function.

**Email**

- Templates behind a port like `SignUpCodeEmailTemplatePort`:
  - **reset code:** the code, that it works for 5 days, and "If you did not ask for this, ignore this email; your password has not changed.";
  - **password changed:** when, and "If this was not you, reset your password now."
- The adapters (Resend, the outbox under `netlify dev`, fake in tests) are the existing ones, chosen by `EMAIL_PROVIDER`.
- **No email configured:** a deployed site with no `EMAIL_PROVIDER` answers both routes 503 `PASSWORD_RESET_UNAVAILABLE` without touching the database. This check comes first, so it reveals nothing about the email.
- Reset does **not** depend on `SIGN_UP_EMAIL_VERIFICATION`. It needs email and `SIGN_UP_CODE_SECRET`; without the secret it fails closed with the same 503.

**Persistence: both stores, one port**

- `PasswordResetRepositoryPort` has `findByEmail`, `create`, a version-guarded `update`, `delete(email)` and `deleteExpired(now)`, matching `PendingSignUpRepositoryPort`.
- **PostgreSQL:** a new table `password_resets`, added in one Drizzle migration.
  - Columns: `email` (primary key), `account_id` (FK to `instructor_accounts`, on delete cascade), `code_hash`, `wrong_tries`, `sent_at timestamptz[]`, `last_sent_at`, `last_message_id`, `created_at`, `expires_at`, `version`.
  - Index on `expires_at`.
  - `instructor_accounts` gains `password_changed_at timestamptz null`.
  - The app role gets access through the existing default privileges, as `db:reset` proved.
- **MongoDB:** a new collection `password_resets` with a unique index on `email` and a TTL index on `expiresAt`. The Instructor Account schema gains `passwordChangedAt`.
- `AppRuntime` picks the adapter by `DATABASE_PROVIDER`, like the other repositories.

**HTTP routes** (one Netlify Function each, in `docs/api/openapi.yaml`, both wrapped by the human-check middleware):

| Route | Body | Answers |
|---|---|---|
| `POST /api/v1/accounts/password-reset` | `email` | 202 `{ status: "reset-requested", resendAfterSec: 60 }`, the same for known and unknown emails and when the send limit skips the email; 400 for a bad email shape; 503 `EMAIL_NOT_SENT`; 503 `PASSWORD_RESET_UNAVAILABLE` |
| `POST /api/v1/accounts/password-reset/confirm` | `email`, `code`, `newPassword` | 200, the sign-in response (account and Account Token); 400 for the password rules; 400 `RESET_CODE_WRONG` with `triesLeft`; 404 `RESET_NOT_FOUND` (never asked, expired, ended by wrong tries, or unknown email); 503 `PASSWORD_RESET_UNAVAILABLE` |

- There is no Account Token on these routes, because the email and code are the proof.
- The MCP adapter gains `request_password_reset` and `confirm_password_reset`, so the parity tests keep passing.
- **Logging:**
  - `"password reset code sent"` with the message id and `accountId`;
  - `"password reset requested for unknown email"` with no email;
  - `"password changed"` with `accountId`.
  - Never the email, the code or a password. `newPassword` joins the redaction list.

**Known limit (out of scope here):** Account Tokens are stateless for 12 hours (audit finding 7), so a reset does not sign out other devices. `passwordChangedAt` is stored now, so that a later change can refuse tokens issued before it once the auth middleware looks up the account.

**Defaults taken (change any):**
- a 5-day life (long enough for a teacher who reads mail late);
- five tries;
- a new code on every request (old codes stop working);
- no new secret (an HKDF label on `SIGN_UP_CODE_SECRET`);
- a uniform 202 for unknown emails;
- signed in after the reset;
- a notice email afterwards;
- the lock lifted by the reset.

## Testing Decisions

- **Domain tests** for Password Reset, using the fixed Clock and code source:
  - start and renew, with the old code refused after a renew;
  - the right code;
  - a wrong code with tries left, and the fifth wrong code;
  - expiry at 5 days (still valid just before, refused at 5 days);
  - `canSend` at 59 s and 60 s, and at the sixth send in an hour.
- **Domain test** for `InstructorAccount.changePassword`: it clears the lock and counter and sets `passwordChangedAt`.
- **Repository contract suite** `password-reset-repository.contract.test.ts` on the in-memory, MongoDB and PostgreSQL adapters (plus the opt-in real Postgres run), including the cascade when an account is deleted. Prior art: `pending-sign-up-repository.contract.test.ts`.
- **Handler tests** with the fake email sender and fake human check (prior art: `tests/functions/instructor-accounts.test.ts`):
  - every answer in the table;
  - a known and an unknown email give byte-identical 202 bodies, and the unknown one sends no email;
  - after confirm, the old password fails, the new one signs in and the lock is cleared;
  - the notice email is sent, and a notice failure still answers 200;
  - nothing sensitive is logged.
- **OWASP suite:** both routes are refused without the bot check token when Turnstile is on, and refuse oversized bodies.
- **Scheduled cleanup:** expired Password Resets are deleted on both stores.
- **BDD:** a new `password-reset-journey.feature`. It signs up, asks for a reset, reads the code from `.netlify/dev-outbox.jsonl`, confirms with a new password, signs in with the new password and fails with the old one. It runs on `dev:local` and `dev:local:postgres`, one feature at a time.
- Bruno docs for both routes; regenerate `docs/api/api-docs.html`.

## Out of Scope

- The React screens: `../password-reset-web/spec.md`.
- Signing out other devices after a reset (finding 7, a later spec).
- Changing the password while signed in, and changing an account's email.
- Reset links (magic links): the code design works across devices and reuses ADR-0011.
- Admin or CLI resets of a password.

## Further Notes

- **No new environment variables.** Reset needs `EMAIL_PROVIDER` (with `RESEND_API_KEY` and `EMAIL_FROM` for Resend) and `SIGN_UP_CODE_SECRET`, even when `SIGN_UP_EMAIL_VERIFICATION` is `off`. The README's production section must say so.
- Free email quota: Resend allows 100 emails a day. One reset is about two emails (the code and the notice).
- Needs ADR-0012, "Password reset by emailed code" (extends ADR-0007 and ADR-0011).
- Tickets: `issues/01`–`04`. 01 comes first, 02 and 03 follow it in either order, and 04 needs the user.

## Comments

**2026-12-23, built (deviations from the text above):**
- **No 429 on the request route.** A 429 for a known email but 202 for an unknown one would reveal who has an account (ask twice within a minute). The send limit now skips the email silently and answers the same 202. `RESET_TOO_SOON` does not exist.
- **No foreign key** from `password_resets.account_id`, like `pending_sign_ups`: accounts are never deleted, and confirm treats a missing account as `RESET_NOT_FOUND`.
- **Confirm has no bot check**, like sign-up verify: the emailed code is the proof. The request route has it.
- Reset services are one optional dependency (`passwordReset`: repo, code hasher, email template). `AppRuntime` provides it only with email and `SIGN_UP_CODE_SECRET`; absent, both routes answer 503. `passwordResetRepo` is always wired, for the daily cleanup.
- The cleanup reuses `delete-expired-sign-ups` (result gains `deletedPasswordResets`; logs `"expired password resets deleted"`).
- Checks: full Vitest green (2195 passed), typecheck clean, lint at the 27-error baseline, boundaries at the 6 pre-existing violations, BDD `password-reset-journey` (4 scenarios) and `teacher-account-journey` (23) on `dev:local`, web build green, and a Chrome run on `dev:local:web`: Login → Forgot your password? → code from the outbox → new password → Game Setup, with the notice email in the outbox.
