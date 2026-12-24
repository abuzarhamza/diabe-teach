# 01: "Forgot your password?" link and the reset screen

**What to build:** A "Forgot your password?" link on Login opens `/reset-password`. Step 1 asks for the email and emails a code; step 2 takes the code and a new password, then signs the teacher in to Game Setup.

**Blocked by:** `../../password-reset/issues/01` (the API routes)

**Status:** done (2026-12-23, `feat/password-reset`)

**Spec:** `../spec.md`

- [x] `accounts-api.ts`: `requestPasswordReset(email, turnstileToken)` and `confirmPasswordReset(email, code, newPassword)` (no bot check on confirm).
- [x] `ResetPasswordPage` at `/reset-password`, with both steps, the Turnstile widget and every sentence in the spec; "I have a code" jumps to step 2.
- [x] Login: a "Forgot your password?" link that carries the typed email.
- [x] Domain tests (the password match, the sentences) and screen tests (each answer, the token stored, Game Setup opened).
- [x] Checked in Chrome on `dev:local:web` instead of a web BDD feature (the API BDD feature covers the journey): the reset ends in Game Setup and the notice email is in the outbox.
- [x] `npm run build:web`, the web tests, lint and typecheck green.
