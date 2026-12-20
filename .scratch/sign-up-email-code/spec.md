# Spec: Sign-up email code (API, MongoDB and PostgreSQL)

**Status:** ready-for-agent

**Scope:** the API only. Both stores stay supported (ADR-0010): every persistence change lands in the MongoDB adapter and the PostgreSQL adapter, behind one repository port. Not in this spec: the React screens (a separate web spec), the bot check (`../teacher-bot-check/spec.md`), the email adapters themselves (`../transactional-email/spec.md`, which this spec depends on).

**Replaces:** the earlier `teacher-email-verification` spec (a link-based design with unverified accounts, removed), decided against in the grilling session of 2026-12-19.

## Problem Statement

Today `Create account` makes an Instructor Account at once, with any email address, and signs the person in. Nothing proves the person can read mail at that address. A stranger can therefore create an account in a teacher's name, and because each email allows one Instructor Account, the real teacher can then never create theirs.

## Solution

Creating an account becomes two steps:

1. **Sign-up** stores a **Pending Sign-up** (email, password hash, a scrambled 8-character code) and emails the code. No Instructor Account exists yet and no Account Token is issued.
2. **Verify** takes the email and the code. The right code turns the Pending Sign-up into the Instructor Account and returns an Account Token, exactly what sign-up returns today.

The code works until it is used, for up to 30 days. Five wrong codes delete the Pending Sign-up. "Send the code again" re-sends the same code, at most once a minute and five times an hour, to protect the free email quota. Every Instructor Account is therefore verified by the time it exists, and accounts made before this change need nothing.

## User Stories

1. As a teacher, I want a code emailed to me when I create an account, so that I can prove the address is mine.
2. As a teacher, I want an 8-character code (letters and digits) I can type on any device, so that it works when my email is on my phone and the app on my laptop.
3. As a teacher, I want the code to keep working until I use it, for up to 30 days, so that I can finish later without a new email.
4. As a teacher, I want the right code to create my account and sign me in at once, so that there is no extra sign-in step.
5. As a teacher who typed a wrong code, I want to be told how many tries are left, so that I can check the email again.
6. As a teacher who used up the tries, I want to start again with Create account, so that I get a new code.
7. As a teacher whose email did not arrive, I want to ask for the code again, so that I can recover from a spam folder or a slow delivery.
8. As a teacher who asks too often, I want to be told how long to wait, so that I know when I can ask again.
9. As a teacher who forgot the password I typed, I want `Create account` again with the same email to replace it and re-send the same code, so that I am not stuck.
10. As a teacher whose email already has an account, I want the same answer as today (already registered), so that I go to sign-in instead.
11. As a teacher whose real email a stranger tried to use, I want no account to exist until the code is entered, so that I can still create mine.
12. As a teacher who signed up before this change, I want my account to work as before, so that my classes are not disrupted.
13. As the site owner, I want no unverified Instructor Accounts, so that the rest of the API (Game Sessions, Curriculum Packs) needs no verified checks.
14. As the site owner, I want only a scrambled code stored, using a secret that is not in the database, so that a database leak reveals no working codes.
15. As the site owner, I want five wrong codes to end the Pending Sign-up, so that nobody can guess an 8-character code.
16. As the site owner, I want re-sends limited to one a minute and five an hour per email, so that nobody can burn the free email quota.
17. As the site owner, I want sign-up to say clearly when the email could not be sent, so that teachers retry instead of waiting for nothing.
18. As the site owner, I want the email service's message id recorded, so that I can trace a missing email with the provider.
19. As the site owner, I want unfinished sign-ups (and their emails) removed after 30 days, so that personal data is not kept longer than needed.
20. As the site owner, I want the same behaviour on MongoDB and PostgreSQL, so that `DATABASE_PROVIDER` stays a free choice.
21. As the site owner, I want codes, emails and passwords never logged, so that logs stay safe to share.
22. As a developer, I want the code written to a local outbox under `netlify dev`, so that local work and BDD need no email account.

## Implementation Decisions

**Domain**

- New aggregate **Pending Sign-up** (glossary entry): one per email (trimmed, lower-cased, as `AccountEmail`). Fields: email, password hash, code hash, wrong-try count, send times in the current hour window, last sent time, last provider message id, created time, expiry (created + 30 days).
- Rules, all with time from the Clock:
  - `start(email, passwordHash, now)` makes a Pending Sign-up and its raw 8-character code (returned once, never stored).
  - `restart(passwordHash, now)` replaces the password hash, keeps the code and the expiry (story 9).
  - `verify(code, now)`: expired gives not-found; a wrong code adds one wrong try and reports tries left; the fifth wrong try ends the Pending Sign-up; the right code yields what the Instructor Account needs.
  - `canSend(now)`: refused within 60 s of the last send, or after 5 sends in the last hour, with the seconds to wait.
- The 8-character code uses capital letters and digits without 0, O, 1 and I (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, the Room Code alphabet); each character comes from a cryptographically secure random source behind a port (tests use a fixed one). A typed code is read in any case, ignoring spaces and dashes.
- **Code scrambling:** HMAC-SHA-256 of the code with `SIGN_UP_CODE_SECRET` (a new Netlify secret, `openssl rand -base64 48`), compared in constant time. Losing the secret only invalidates unfinished sign-ups.

**Use cases (application layer)**

- `StartSignUp(email, password)`:
  - checks the password policy;
  - refuses with 409 `EMAIL_ALREADY_REGISTERED` if an Instructor Account has the email (no email sent);
  - starts or restarts the Pending Sign-up, then sends the code if `canSend` allows. When an earlier send is too recent, it answers 202 without sending.
  - On a send failure it keeps the Pending Sign-up and answers 503 `EMAIL_NOT_SENT`.
- `VerifySignUp(email, code)`: on the right code, creates the Instructor Account (with the stored password hash), deletes the Pending Sign-up, issues the Account Token. The two writes use the stores' own guarantees; if the account insert hits the unique email (a race), the Pending Sign-up is deleted and the answer is 409.
- `ResendSignUpCode(email)`: re-sends the same code under `canSend`. The code is not recoverable from its hash, so the Pending Sign-up keeps the raw code **encrypted** (AES-256-GCM, key derived from `SIGN_UP_CODE_SECRET`) next to the hash, and re-send decrypts it.
- `DeleteExpiredSignUps(now)`: used by a daily Netlify scheduled function.

**Email (port from `../transactional-email/spec.md`)**

- `EmailSenderPort.send({ to, subject, text, html })` returns `{ messageId }`; the use cases store the message id.
- `EMAIL_PROVIDER=resend` (later others) picks the adapter in `AppRuntime`, the same way `DATABASE_PROVIDER` picks the store. Under `netlify dev` the outbox adapter is always used. A deployed site with no `EMAIL_PROVIDER` answers `StartSignUp` with a configuration error instead of pretending to send.
- The email says: the code, that it works for 30 days, and "If you did not ask for this, ignore this email."

**Persistence: both stores, one port**

- New outbound repository port `PendingSignUpRepositoryPort`: `findByEmail`, `save` (create or replace by email), `delete(email)`, `deleteExpired(now)`, guarded by a version number like the Game Session repository.
- **PostgreSQL:** a new table `pending_sign_ups` in one Drizzle migration: `email` (primary key), `password_hash`, `code_hash`, `code_ciphertext`, `wrong_tries`, `sent_at` (`timestamptz[]` for the hour window), `last_sent_at`, `last_message_id`, `created_at`, `expires_at`, `version`, plus an index on `expires_at`. Plain columns, no JSONB (the adapter's schema rules). The app role's grants from `npm run db:setup:*` cover the new table through default privileges.
- **MongoDB:** a new collection `pending_sign_ups` with a unique index on `email` and a TTL index on `expires_at`, so MongoDB also deletes expired documents by itself.
- `AppRuntime` wires the Mongo or Postgres repository from `DATABASE_PROVIDER`, as for the other three repositories.

**HTTP routes (one Netlify Function each, `docs/api/openapi.yaml`)**

| Route | Body | Answers |
|---|---|---|
| `POST /api/v1/accounts/sign-up` (changed) | `email`, `password` | 202 `{ status: "code-sent", resendAfterSec }`; 400 email/password rules; 409 `EMAIL_ALREADY_REGISTERED`; 503 `EMAIL_NOT_SENT` |
| `POST /api/v1/accounts/sign-up/verify` (new) | `email`, `code` | 201 the account and Account Token (today's sign-up response); 400 `SIGN_UP_CODE_WRONG` with `triesLeft`; 404 `SIGN_UP_NOT_FOUND` (never started, expired, or ended by wrong tries); 409 `EMAIL_ALREADY_REGISTERED` (race) |
| `POST /api/v1/accounts/sign-up/resend` (new) | `email` | 202 `{ status: "code-sent", resendAfterSec }`; 404 `SIGN_UP_NOT_FOUND`; 429 `RESEND_TOO_SOON` with `retryAfterSec`; 503 `EMAIL_NOT_SENT` |

- No Account Token on these routes: the email and code are the proof. The bot check, when built (`../teacher-bot-check/`), wraps `sign-up` and `resend`.
- Sign-in is unchanged. An email with only a Pending Sign-up answers sign-in as an unknown account does today.
- **Logging:** `"sign-up code sent"` / `"sign-up code not sent"` with the message id, `"sign-up verified"` with the new `accountId`. Never the email, code or password; `code` and `email` stay in the redaction list.

**Defaults taken without an answer in grilling (change any):** Q10 503 `EMAIL_NOT_SENT` and keep the Pending Sign-up; Q11 delivered/bounced webhooks later; Q12 `EMAIL_PROVIDER` setting; Q13 storage and daily cleanup; Q14 the routes above; Q15 restart keeps the code and the 30-day expiry, replaces the password.

## Testing Decisions

- Good tests check behaviour through public seams, not internals.
- **Domain tests** for Pending Sign-up with the fixed Clock and code source: start, restart, right code, wrong code with tries left, fifth wrong code, expiry at 30 days, `canSend` at 59 s / 60 s and at the sixth send in an hour.
- **Repository contract suite** `pending-sign-up-repository.contract.test.ts`, one suite run against the in-memory, MongoDB (in-memory server) and PostgreSQL (in-memory Postgres; plus the opt-in real Postgres run) adapters: save, replace, find, delete, delete expired, version conflict. Prior art: `instructor-account-repository.contract.test.ts`.
- **Handler tests** for the three routes with the fake email sender (prior art: `tests/functions/instructor-accounts.test.ts`): each answer in the table, the 409 race, no email for an existing account, message id stored, nothing sensitive logged.
- **Scheduled cleanup** test: expired rows go, others stay, on both stores.
- **BDD:** `teacher-account-journey.feature` signs up, reads the code from `.netlify/dev-outbox.jsonl`, verifies, then signs in; run on both `dev:local` (MongoDB) and `dev:local:postgres`. Other features that create teachers go through the same steps.
- Bruno docs for the three routes.

## Out of Scope

- The React screens (Create account, Enter your code, Send the code again): a separate web spec.
- The bot check (`../teacher-bot-check/`), the email adapters (`../transactional-email/`).
- Delivered/bounced webhooks from the email service (a later spec).
- Password reset and changing an account's email (later specs on the same port).
- Migrating MongoDB data to PostgreSQL.

## Further Notes

- New environment variables: `SIGN_UP_CODE_SECRET` (secret), `EMAIL_PROVIDER`, plus the provider's own key (for Resend, `RESEND_API_KEY` and `EMAIL_FROM`).
- Free email quota at launch: Resend 100 emails a day. One sign-up is about one email.
- Needs an ADR: "Instructor Accounts are created only after an emailed code" (extends ADR-0007).
- Grilling decisions (2026-12-19): 8-character code (first 8 digits; changed to letters and digits the same day); valid until used, up to 30 days; 5 wrong tries end it; same code re-sent, 1 a minute and 5 an hour; pending sign-up first (Q2); 409 for an existing account (Q8); scrambled with `SIGN_UP_CODE_SECRET` (Q9).
- Tickets: `issues/01`–`06` (01 first; 02–05 after 01 in any order; 06 needs the user).
