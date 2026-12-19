# 01: Verification email at sign-up and the verify-email page

**What to build:** `Create account` sends the teacher an email with a one-time link (`/verify-email?token=…`, 24-hour expiry). Opening it shows "Your email is verified"; an old, used or unknown link shows a clear message. `GET /api/v1/accounts/me` reports `emailVerified`. Accounts created before this change count as verified. Locally the email goes to `.netlify/dev-outbox.jsonl`; in production through `EmailSenderPort` (transactional-email). Nothing is blocked yet for unverified accounts (ticket 02).

**Blocked by:** transactional-email 01 (`EmailSenderPort`)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] `InstructorAccount` issues a verification (raw token returned once, SHA-256 hash stored, expiry from the Clock) and verifies it (constant-time compare; refuses expired, used, unknown); domain tests.
- [ ] Both stores: Postgres migration (new nullable columns, `email_verified_at = created_at` for existing rows) and the Mongo fields; the repository contract suite covers in-memory, Mongo and Postgres.
- [ ] `POST /api/v1/accounts/verify-email` (200 / 400 `VERIFICATION_TOKEN_INVALID`); sign-up and `me` add `emailVerified`; the link uses `URL` or `DEPLOY_PRIME_URL`; the token is never logged (redact `verificationToken`).
- [ ] Web `/verify-email` route with its three states; screen tests.
- [ ] `teacher-account-journey.feature` reads the link from the outbox and verifies.
- [ ] Glossary entry for a verified email; ADR "Verified Instructor Account emails and a server-side human check".
