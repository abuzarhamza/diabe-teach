# 01: Sign-up and "send the code again" email what an injected template returns

**What to build:** `StartSignUp` and `ResendSignUpCode` receive a sign-up code email template (a new outbound port, `render({ code, validForDays })` → `{ subject, text, html }`) next to the email sender, and send exactly what it returns, addressed to the Pending Sign-up's email. Today's wording moves unchanged into a default template, so teachers see no difference yet. `AppRuntime` builds the template once and gives it to both use cases. Both stores.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] New outbound port for the sign-up code email template; `EmailSenderPort` unchanged.
- [ ] Both use cases take the template by injection and no longer compose the email themselves; the shared send step (log "sign-up code not sent" with the error code only, rethrow) takes the template.
- [ ] Handler tests: with a fake template that returns fixed content, sign-up and resend send that content to the right address; all existing answers (202, 409, 429, 503, message id stored, nothing sensitive logged) stay green.
- [ ] The default template's text still contains "sign-up code is XXXXXXXX", so the BDD `teacher-account-journey` passes unchanged on `dev:local` and `dev:local:postgres`.
- [ ] ADR-0011 and the transactional-email spec say the email's content comes from an injected template.
