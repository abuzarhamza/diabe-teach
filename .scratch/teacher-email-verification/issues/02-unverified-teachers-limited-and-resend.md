# 02: Unverified teachers are limited and can resend the email

**What to build:** A signed-in teacher whose email is not verified sees "Check your email to verify your address" with `Send the email again`, and cannot start a classroom or study Game Session or register, archive or unarchive Curriculum Packs (403 `EMAIL_NOT_VERIFIED`, shown in plain words). Resending is limited to one email per 60 seconds and 5 per 24 hours (429 `VERIFICATION_EMAIL_RATE_LIMITED` with `retryAfterSec`). Solo Practice and learners are unaffected.

**Blocked by:** 01

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] `POST /api/v1/accounts/me/verification-email` (Account Token): 202, 409 `EMAIL_ALREADY_VERIFIED`, 429 with `retryAfterSec`; resend guard in the domain with domain tests.
- [ ] Create Game Session (classroom, study-rct), register Pack Version, archive and unarchive answer 403 `EMAIL_NOT_VERIFIED` for an unverified account; handler tests for each; Solo Practice unchanged.
- [ ] `openapi.yaml` and Bruno docs updated for the new route and answers.
- [ ] Web: the unverified notice with `Send the email again` (cooldown shown), and `ErrorBanner` wording for `EMAIL_NOT_VERIFIED`; screen tests.
- [ ] Classroom and assessment BDD features verify their teacher first and still pass on MongoDB and Postgres.
