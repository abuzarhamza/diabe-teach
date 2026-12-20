# 02: SIGN_UP_EMAIL_VERIFICATION turns the emailed code on or off

**What to build:** with `SIGN_UP_EMAIL_VERIFICATION=off`, `POST /api/v1/accounts/sign-up` creates the Instructor Account at once and answers 201 with the account and Account Token (no email, no Pending Sign-up, no secret or email provider needed). Verify and resend answer 404 `SIGN_UP_NOT_FOUND`. `on` or unset keeps today's 202 flow. Any other value stops start-up with a clear error. Both stores.

**Blocked by:** 01

**Status:** done

**Spec:** `../spec.md`

- [x] AppRuntime reads the setting (unset is `on`, a bad value throws); `off` needs no `SIGN_UP_CODE_SECRET` and no `EMAIL_PROVIDER`.
- [x] Off mode handler tests: 201 with a working Account Token, no email, no Pending Sign-up, 409, 400, verify and resend 404. On-mode tests unchanged.
- [x] Log "instructor account created" with `verification` and `accountId`, never the email.
- [x] Contract: sign-up has 201 and 202; request schemas, Bruno, MCP description, parity and drift tests updated.
- [x] ADR-0011 dated line; the email settings table lists the setting.

## Comments

- 2026-12-19: Done. `AppRuntime` reads `SIGN_UP_EMAIL_VERIFICATION` (trimmed, any case; unset is `on`; other values throw) and passes it in `ProductionDependencies.signUpEmailVerification`. With `off` the sign-up route (and MCP `sign_up_instructor`) runs the new `SignUpWithoutVerificationUseCase` (the pre-ADR-0011 sign-up, restored from history) and answers 201 with verify's body; verify and resend 404 because no Pending Sign-up exists. "instructor account created" is logged with `verification` and `accountId` in both paths ("sign-up verified" is kept on the verify path). OpenAPI sign-up has 201 + 202; Bruno saves the Account Token on 201; contract, parity and drift tests cover it. ADR-0011, the settings table, the log table and `.env.dev.yaml.example` updated. Checks: typecheck, vitest 2038 passed, lint 27, boundaries 6, BDD teacher-account-journey on dev:local and dev:local:postgres (23/23 each).
