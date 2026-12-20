# 04: The site owner sends the real email and checks it in their mail apps

**What to build:** with a Resend API key, the owner runs the test-send command to their own inbox and checks the email on a phone and a computer, in light and dark mode. The test sender can be `onboarding@resend.dev` until the domain is verified.

**Blocked by:** 02, 03

**Status:** ready-for-human

**Spec:** `../spec.md`

- [ ] `RESEND_API_KEY` (and `EMAIL_FROM`) set in the shell only, never committed.
- [ ] `npm run email:test-sign-up-code -- --to <your address>` gives a message id.
- [ ] The email arrives, is not in spam, the code is easy to read and copy, and the button opens `/verify-email`.
- [ ] Looks right in at least Gmail (web and phone) and one other app, light and dark.
