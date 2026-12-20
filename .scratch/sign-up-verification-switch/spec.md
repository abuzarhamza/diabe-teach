# Spec: Turn sign-up email verification on or off, and a fixed local code (API)

**Status:** ready-for-agent

**Scope:** the API only. The web side is `../sign-up-verification-switch-web/spec.md`. Builds on `../sign-up-email-code/spec.md` (ADR-0011) and `../sign-up-code-email-template/spec.md`.

## Problem Statement

Sign-up always needs an emailed code, so the site cannot go live until Resend, a verified domain and `SIGN_UP_CODE_SECRET` are all set up. And on a developer's machine, every sign-up means opening the local outbox file to find a random code.

## Solution

1. A setting, `SIGN_UP_EMAIL_VERIFICATION` (`on` or `off`, default `on`). With `on`, sign-up works as ADR-0011 says. With `off`, `Create account` makes the Instructor Account at once and answers 201 with the Account Token, as before ADR-0011, and no email is sent.
2. Under `netlify dev` only, every sign-up code is `88888888`, so a developer can type it right away. A deployed site always uses the secure random code.

## User Stories

1. As the site owner, I want to turn email verification off, so that teachers can sign up before the email service is ready.
2. As the site owner, I want verification on by default, so that forgetting the setting never weakens sign-up.
3. As the site owner, I want to turn verification on later with one setting, so that I need no code change or redeploy of new code.
4. As the site owner, I want sign-up with verification off to need neither `SIGN_UP_CODE_SECRET` nor an email provider, so that the site works with only the database and token secrets.
5. As the site owner, I want an unknown value of the setting to stop the function with a clear error, so that a typo never silently picks a mode.
6. As a teacher on a site with verification off, I want Create account to sign me in at once, so that I can start a game.
7. As a teacher on a site with verification off, I want "Enter your code" and "Send the code again" to answer "no sign-up is waiting", so that nothing breaks if I open that screen.
8. As a teacher, I want an email that already has an account to get 409 in both modes, so that I go to sign-in.
9. As a teacher, I want the same password rules in both modes, so that sign-up is the same apart from the code.
10. As a developer, I want every local sign-up code to be `88888888`, so that I can finish sign-up without opening the outbox.
11. As the site owner, I want the fixed code impossible on a deployed site, so that nobody can sign up with an email they do not own.
12. As a developer, I want local emails still written to the outbox (no real sending), so that the BDD tests can count emails.
13. As a developer, I want the mode and the fixed code covered by tests, so that a later change cannot weaken them.
14. As the site owner, I want logs to say which mode created an account, without the email, so that I can tell verified accounts from unverified ones.
15. As an AI agent using MCP, I want `sign_up_instructor` to describe both answers, so that I know whether to ask for a code.

## Implementation Decisions

- **Setting:** `SIGN_UP_EMAIL_VERIFICATION` is read in `AppRuntime` like `EMAIL_PROVIDER`: trimmed, `on` or `off`, unset means `on`, anything else throws a clear error at start-up.
- **Off mode:** the sign-up route uses a use case that creates the Instructor Account directly (password policy, 409 `EMAIL_ALREADY_REGISTERED`, Argon2id hash, Account Token), the behaviour before ADR-0011, and answers 201 with the account and Account Token. It sends no email and never touches Pending Sign-ups. Verify and resend stay deployed and answer 404 `SIGN_UP_NOT_FOUND`, because no Pending Sign-up exists. With verification off, a missing `SIGN_UP_CODE_SECRET` or email provider is not an error.
- **On mode:** unchanged (202 `code-sent`).
- **Mode in the route, not the domain:** the mode decides which use case the route runs. Domain rules are unchanged. The log `"instructor account created"` carries `verification: "email-code" | "off"` and the `accountId`, never the email.
- **Fixed local code:** when `NETLIFY_DEV=true`, `AppRuntime` uses `FixedSignUpCodeSource` with the exported constant `DEV_ONLY_SIGN_UP_CODE = "88888888"` (valid: 8 is in the code alphabet). Otherwise it always uses the cryptographically secure source. The same rule already guards `DEV_ONLY_SIGN_UP_CODE_SECRET`. The local email sender stays the outbox.
- **Contract:** `docs/api/openapi.yaml` gives sign-up both 201 (verification off, the account and Account Token) and 202 (verification on). Request schemas, Bruno and MCP descriptions follow.
- **Docs:** ADR-0011 gets a dated line on the switch and the fixed local code. The email settings table lists `SIGN_UP_EMAIL_VERIFICATION`.

## Testing Decisions

- Test what the HTTP caller sees, with handler tests (prior art: `tests/functions/instructor-accounts.test.ts`):
  - verification off: sign-up answers 201 with an Account Token that works on `GET /accounts/me`, no email, no Pending Sign-up; 409 for an existing email; 400 for a short password; verify and resend answer 404;
  - verification on: everything unchanged.
- AppRuntime tests (prior art: `tests/app-runtime-sign-up-code-secret.test.ts`):
  - unset means `on`; a bad value throws;
  - `off` needs no secret and no email provider;
  - under `NETLIFY_DEV=true` the code source gives `88888888`; without it the source is the crypto one.
- BDD `teacher-account-journey` runs on `dev:local` and `dev:local:postgres` (verification on, fixed code), with one scenario that types `88888888` directly. Verification-off BDD is out of scope, because `dev:local` runs with it on.
- Contract tests: sign-up lists 201 and 202.

## Out of Scope

- Marking accounts as verified or unverified, or verifying accounts made while verification was off.
- The React screen changes (web spec).
- A per-request or per-email mode.

## Further Notes

- Merging PR #32 with `SIGN_UP_EMAIL_VERIFICATION=off` set in Netlify lets the site take sign-ups before Resend is ready. Teachers who sign up while it is off are not email-verified, the risk ADR-0011 was written against, so turn it on as soon as email works.
- Tickets: `issues/01` (fixed local code), `issues/02` (the switch; after 01).
