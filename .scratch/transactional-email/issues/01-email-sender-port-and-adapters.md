# 01: EmailSenderPort with Resend, local outbox and fake adapters

**What to build:** The API can send an email through `EmailSenderPort`. Deployed with `RESEND_API_KEY`, it goes through Resend; under `netlify dev` it lands in `.netlify/dev-outbox.jsonl`; in tests it stays in memory; a deploy with no email configured fails closed with a clear configuration error.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [x] Port and `EmailDeliveryFailedError` in the application layer; boundary rules pass.
- [x] `ResendEmailSender` (`resend` package, 10 s timeout, logs only message id and outcome) with stubbed-client tests.
- [x] `OutboxEmailSender` (git-ignored file) and `FakeEmailSender`, with tests.
- [x] `send` returns the provider message id; `AppRuntime` picks the adapter from `EMAIL_PROVIDER` (resend / outbox under netlify dev / fail-closed); test for each case.
- [x] Redaction backstop for `to`, `html`, `text`; env table updated.

## Comments

**2026-12-19:** Built on `feat/sign-up-email-code`. `EmailSenderPort` (`src/application/ports/outbound/email-sender.port.ts`) and `EmailDeliveryFailedError` / `EmailNotConfiguredError` (`src/application/errors/email-errors.ts`, code `EMAIL_NOT_SENT`, a `DomainError` so sign-up ticket 04 only has to map it to 503). Adapters in `src/adapters/outbound/email/`: `ResendEmailSender` (`resend` 6.50, 10 s timeout, logs `messageId`/`outcome`/`providerError` only), `OutboxEmailSender`, `FakeEmailSender` (`sent`, `failing`), `UnconfiguredEmailSender`. `AppRuntime` wires `emailSender` from `EMAIL_PROVIDER` (env only, no YAML key). Redaction: `text` and `html` at depth 0-2, but `to` only at depth 1-2, because a top-level `to` is the target phase of "session phase changed" (key-event-logs test). Env table and section 4 of `docs/agents/api-architecture.md` updated. Ticket 02 (Resend account and domain) still needs the user.

