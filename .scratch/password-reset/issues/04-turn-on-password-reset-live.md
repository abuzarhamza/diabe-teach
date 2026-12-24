# 04: Turn on password reset live

**What to build:** Production can send reset emails. The migration is applied, the email settings are in Netlify, and the README says what reset needs.

**Blocked by:** 01–03 merged, and the web screens (`../../password-reset-web/`) merged, or the API is only reachable by hand

**Status:** ready-for-human (Netlify settings and the production migration are the owner's)

**Spec:** `../spec.md`

- [ ] README production section: reset needs `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM` and `SIGN_UP_CODE_SECRET`, even with `SIGN_UP_EMAIL_VERIFICATION=off`. Without them, reset answers `PASSWORD_RESET_UNAVAILABLE`. Add a troubleshooting row.
- [ ] Owner: set the variables in Netlify (Functions scope; the key and the secret marked as secrets) and redeploy.
- [ ] Owner: run `npm run db:migrate` against production as the owner role (adds `password_resets` and `password_changed_at`).
- [ ] Agent, read-only: the prod doctor checks that `POST {}` to both routes answers 400 `INVALID_REQUEST_BODY` (no database access).
- [ ] Owner: reset their own password on production and confirm that the code and the notice emails arrive.
