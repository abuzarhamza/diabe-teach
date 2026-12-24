# 03: "Password changed" notice and daily cleanup

**What to build:** After a successful reset, the teacher gets an email saying their password was changed, with "If this was not you, reset your password now." A failure to send it is logged and doesn't fail the reset. The daily scheduled cleanup also deletes expired Password Resets on both stores.

**Blocked by:** 01

**Status:** done (2026-12-23, `feat/password-reset`)

**Spec:** `../spec.md`

- [x] The password-changed email template (checked through the route tests: subject, recipient; the code email's text, 5 days and link).
- [x] `ConfirmPasswordReset` sends the notice. A notice failure still answers 200 and logs `"password changed notice not sent"` with no email.
- [x] The daily function (`delete-expired-sign-ups`) also deletes expired Password Resets. Rename it if that reads better, keeping the schedule.
- [x] Cleanup test for the use case (in-memory); `deleteExpired` itself is covered on MongoDB and PostgreSQL by the repository contract suite.
