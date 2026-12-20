# 01: Sign-up and "send the code again" email what an injected template returns

**What to build:** `StartSignUp` and `ResendSignUpCode` receive a sign-up code email template (a new outbound port, `render({ code, validForDays })` → `{ subject, text, html }`) next to the email sender, and send exactly what it returns, addressed to the Pending Sign-up's email. Today's wording moves unchanged into a default template, so teachers see no difference yet. `AppRuntime` builds the template once and gives it to both use cases. Both stores.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] New outbound port for the sign-up code email template; `EmailSenderPort` unchanged.
- [x] Both use cases take the template by injection and no longer compose the email themselves; the shared send step (log "sign-up code not sent" with the error code only, rethrow) takes the template.
- [x] Handler tests: with a fake template that returns fixed content, sign-up and resend send that content to the right address; all existing answers (202, 409, 429, 503, message id stored, nothing sensitive logged) stay green.
- [x] The default template's text still contains "sign-up code is XXXXXXXX", so the BDD `teacher-account-journey` passes unchanged on `dev:local` and `dev:local:postgres`.
- [x] ADR-0011 and the transactional-email spec say the email's content comes from an injected template.

## Comments

**2026-12-19:** Built in `1d3df60`. New outbound port `SignUpCodeEmailTemplatePort` (`src/application/ports/outbound/sign-up-code-email-template.port.ts`, `render({ code, validForDays })` → `{ subject, text, html }`). Default adapter `PlainSignUpCodeEmailTemplate` (`src/adapters/outbound/email/`) holds today's wording unchanged, with "30" now taken from `validForDays`. `SignUpCodeEmail` is now an instance service built from `{ emailSender, template }`; it derives `validForDays` from `PendingSignUp.LIFETIME_MS` and still logs "sign-up code not sent" with the error code only, then rethrows. Both use cases take `signUpCodeEmailTemplate` next to `emailSender`. `ProductionDependencies` has an optional `signUpCodeEmailTemplate`, `AppRuntime` builds it once, and the sign-up and resend routes pass it. Two new handler tests in `tests/functions/instructor-accounts.test.ts` use a fixed fake template. Deviation: `McpServerDependencies` also needed the template, because the MCP account tools build the same use cases. It is wired in `netlify/functions/mcp.ts`, `scripts/mcp-stdio.ts` and the MCP test harness. The default adapter is named `PlainSignUpCodeEmailTemplate` so that ticket 02 can add `ConceptChainSignUpCodeEmailTemplate`. Checks: typecheck clean, vitest 1986 passed (23 skipped), lint 27 (baseline), boundaries 6 (baseline), BDD `teacher-account-journey` 22/22 on `dev:local` and `dev:local:postgres`.
