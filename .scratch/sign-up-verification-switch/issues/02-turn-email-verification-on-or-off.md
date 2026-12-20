# 02: SIGN_UP_EMAIL_VERIFICATION turns the emailed code on or off

**What to build:** with `SIGN_UP_EMAIL_VERIFICATION=off`, `POST /api/v1/accounts/sign-up` creates the Instructor Account at once and answers 201 with the account and Account Token (no email, no Pending Sign-up, no secret or email provider needed). Verify and resend answer 404 `SIGN_UP_NOT_FOUND`. `on` or unset keeps today's 202 flow. Any other value stops start-up with a clear error. Both stores.

**Blocked by:** 01

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] AppRuntime reads the setting (unset is `on`, a bad value throws); `off` needs no `SIGN_UP_CODE_SECRET` and no `EMAIL_PROVIDER`.
- [ ] Off mode handler tests: 201 with a working Account Token, no email, no Pending Sign-up, 409, 400, verify and resend 404. On-mode tests unchanged.
- [ ] Log "instructor account created" with `verification` and `accountId`, never the email.
- [ ] Contract: sign-up has 201 and 202; request schemas, Bruno, MCP description, parity and drift tests updated.
- [ ] ADR-0011 dated line; the email settings table lists the setting.
