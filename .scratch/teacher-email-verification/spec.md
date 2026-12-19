# Spec: Verified Instructor Account emails

**Status:** ready-for-agent

**Blocked by spec:** `../transactional-email/spec.md` (needs `EmailSenderPort`).

## Problem Statement

Anyone can create an Instructor Account with any email address, including one they do not own, because the app never checks that the person signing up can read mail at that address. Someone could run Game Sessions or publish Curriculum Packs in a colleague's name.

## Solution

After `Create account`, the teacher gets an email with a one-time link. Opening it marks the Instructor Account's email as verified. Until then, the teacher can sign in, sees "Check your email to verify your address" with a `Send the email again` button, and cannot start classroom Game Sessions or register, archive or unarchive Curriculum Packs. Accounts that existed before this change count as verified. Solo Practice and learners are unaffected.

## User Stories

1. As a teacher, I want an email with a link right after I create my account, so that I can prove the address is mine.
2. As a teacher, I want the link to work by opening it once in my browser, so that I do not have to copy codes.
3. As a teacher, I want a clear page after I open the link ("Your email is verified"), so that I know it worked.
4. As a teacher whose link is old or already used, I want a clear message and a way to get a new one, so that I am not stuck.
5. As a teacher who has not verified yet, I want to sign in and see what to do, so that a missing email does not lock me out.
6. As a teacher who has not verified yet, I want `Send the email again`, so that I can recover from a lost or spam-filtered email.
7. As a teacher, I want resends limited, so that I cannot flood my own inbox by accident.
8. As a teacher who signed up before this change, I want my account to keep working with no extra step, so that my classes are not disrupted.
9. As a school, I want only teachers who own their email to run Game Sessions, so that nobody acts in a colleague's name.
10. As the site owner, I want unverified accounts unable to start classroom Game Sessions or change Curriculum Packs, so that fake accounts cannot use the platform.
11. As the site owner, I want the link to expire after 24 hours and work only once, so that a leaked old email is useless.
12. As the site owner, I want only a hash of the link's token stored, so that a database leak reveals no working links.
13. As the site owner, I want a preview's email to link back to that preview, so that testing never touches production.
14. As a developer, I want the BDD teacher journey to verify through the local outbox, so that the flow is tested end to end.
15. As a learner, I want joining and Solo Practice unchanged, so that verification never affects a class.

## Implementation Decisions

- Glossary: an Instructor Account's email is *verified* once its owner has opened a verification link sent to it. Learners still have no accounts and no email.
- Domain: `InstructorAccount` gains `emailVerifiedAt: Date | null` and a pending verification (token hash, expiry, resend counters). It issues a verification (raw token returned once, SHA-256 hash kept, 24 h expiry from the Clock), verifies a raw token (constant-time compare; refuses expired, used or unknown), and guards resends (1 per 60 s, 5 per 24 h).
- Existing accounts: the Postgres migration sets `email_verified_at = created_at`; the Mongo adapter treats a missing field on old documents the same way.
- Persistence (both stores, ADR-0010): new nullable columns on `instructor_accounts` (`email_verified_at`, `verification_token_hash`, `verification_expires_at`, `verification_sent_count`, `verification_window_started_at`) in one Drizzle migration; the same fields on the Mongo document. The app role's grants (`db:setup:*`) cover new columns automatically.
- API (`docs/api/openapi.yaml`):
  - `POST /api/v1/accounts/sign-up` also sends the email; response adds `emailVerified: false`.
  - `POST /api/v1/accounts/verify-email` `{ token }`: 200 `{ emailVerified: true }`; 400 `VERIFICATION_TOKEN_INVALID`. No auth: the token is the proof.
  - `POST /api/v1/accounts/me/verification-email` (Account Token): 202; 409 `EMAIL_ALREADY_VERIFIED`; 429 `VERIFICATION_EMAIL_RATE_LIMITED` with `retryAfterSec`.
  - `GET /api/v1/accounts/me` adds `emailVerified`.
  - Create Game Session (classroom, study-rct), register Pack Version, archive and unarchive answer 403 `EMAIL_NOT_VERIFIED` for an unverified account. Solo Practice (no Account Token) unchanged.
- Link: `https://<site>/verify-email?token=<raw>`, origin from Netlify's `URL`, or `DEPLOY_PRIME_URL` on previews. The token is never logged (redact `verificationToken`).
- Web (ADR-0008): a `/verify-email` route (verifying, verified, invalid or expired with a way to resend after sign-in); the unverified notice with `Send the email again` and its cooldown; `ErrorBanner` wording for the new codes.
- ADR: "Verified Instructor Account emails" (extends ADR-0007).

## Testing Decisions

- Domain tests with the fixed Clock: issue, verify, expiry, reuse, wrong token, resend guard.
- The instructor account repository contract suite covers the new fields on in-memory, Mongo and Postgres.
- Handler tests with `FakeEmailSender`: sign-up sends one message with a working link; verify-email states; resend states; each 403 `EMAIL_NOT_VERIFIED` route.
- Web screen tests for `/verify-email` and the notice.
- BDD: `teacher-account-journey.feature` reads the link from `.netlify/dev-outbox.jsonl`; classroom and assessment features verify their teacher first; both stores.

## Out of Scope

- Password reset (a later spec on the same `EmailSenderPort`).
- Changing an account's email address.
- Deleting unverified accounts after a time limit.

## Further Notes

- Tickets: `issues/01` (send and verify), `issues/02` (limit unverified and resend), `issues/03` (live check, needs the user).
