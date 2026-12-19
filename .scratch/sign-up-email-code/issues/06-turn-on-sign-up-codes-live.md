# 06: Turn on sign-up codes on the live site

**What to build:** The live site creates Instructor Accounts only after an emailed code. Secrets set, a real sign-up proven on a deploy preview (Neon `dev`), then on production.

**Blocked by:** 01, 02, 03, 04, 05, transactional-email 02, and the web "Enter your code" screen (separate web spec)

**Status:** ready-for-human (needs the user's Netlify settings and an inbox they control)

**Spec:** `../spec.md`

- [ ] Netlify, Production and Deploy Previews (different values): `SIGN_UP_CODE_SECRET` (secret, `openssl rand -base64 48`), `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`.
- [ ] Production database migrated with `npm run db:setup:prod` (adds `pending_sign_ups`; the app role gets access through default privileges).
- [ ] Deploy preview: sign up with the user's inbox, the code arrives, a wrong code shows tries left, the right code signs in; resend shows the wait.
- [ ] Production: the same once; the test account removed afterwards.
