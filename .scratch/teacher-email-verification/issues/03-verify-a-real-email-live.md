# 03: Verify a real email on a preview and on the live site

**What to build:** Proof that a real teacher can sign up, receive the email, verify, and then run a classroom game, first on a deploy preview (Neon `dev`), then once on production.

**Blocked by:** 02, transactional-email 02, teacher-bot-check 02

**Status:** ready-for-human (needs an inbox the user controls)

**Spec:** `../spec.md`

- [ ] Deploy preview: sign up with the user's inbox, the email arrives, the link opens the preview's `/verify-email` and shows "verified"; before verifying, Game Setup answers 403 `EMAIL_NOT_VERIFIED`; `Send the email again` works and then rate-limits.
- [ ] Production: the same sign-up and verify once; the test account removed afterwards.
