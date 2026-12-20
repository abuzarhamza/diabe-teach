# 03: A command that sends the sign-up code email through Resend to a test address

**What to build:** `npm run email:test-sign-up-code` renders the default template with a sample code and sends it through the existing Resend sender (the official `resend` package), reading `RESEND_API_KEY` and `EMAIL_FROM` from the shell. By default it sends to `delivered@resend.dev`; `--to <address>` sends to the owner's inbox. It prints the message id only, never the key, and says clearly what is missing when a variable is unset.

**Blocked by:** 01

**Status:** done

**Spec:** `../spec.md`

- [x] Unit test with a stubbed Resend client: the default recipient is `delivered@resend.dev`, `--to` overrides it, the template's subject, text and HTML are sent, and the key never appears in the output.
- [x] A missing `RESEND_API_KEY` or `EMAIL_FROM` stops with a clear message and sends nothing.
- [x] The deploy guide notes `onboarding@resend.dev` as a sender for testing before the domain is verified (it only delivers to the Resend account owner's address).

## Comments

**2026-12-19:** Built. `npm run email:test-sign-up-code` runs `scripts/send-test-sign-up-code-email.ts` (`node --import tsx`, no env file). The exported `sendTestSignUpCodeEmail({ env, args, createClient, output })` parses `--to` with `node:util` `parseArgs` (strict; an unknown option exits 2), checks `RESEND_API_KEY` and `EMAIL_FROM` (blank counts as missing; the message names each missing one, exit 1, no client built), renders `ConceptChainSignUpCodeEmailTemplate` (optional `SITE_URL`) with the sample code `K7MPQ2RX` and `SignUpCodeEmail.VALID_FOR_DAYS`, and sends through `ResendEmailSender`. Success prints the recipient and the message id only. A failure prints one line with Resend's error name and message (or the thrown message), the key replaced by `[redacted]`, no stack, exit 1. Tests: `tests/send-test-sign-up-code-email.test.ts` (12, stubbed client). Docs: "Test the sign-up email with Resend" in `docs/agents/api-architecture.md` §env, plus a `SITE_URL` row in the env table. No real send was made (no key here); the owner runs `RESEND_API_KEY=... EMAIL_FROM="Concept Chain <onboarding@resend.dev>" npm run email:test-sign-up-code -- --to <owner's Resend address>`. Checks: typecheck clean, vitest 2015 passed (23 skipped), lint 27 (baseline), boundaries 6 (baseline).
