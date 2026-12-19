# 01: EmailSenderPort with Resend, local outbox and fake adapters

**What to build:** The API can send an email through `EmailSenderPort`. Deployed with `RESEND_API_KEY`, it goes through Resend; under `netlify dev` it lands in `.netlify/dev-outbox.jsonl`; in tests it stays in memory; a deploy with no email configured fails closed with a clear configuration error.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Port and `EmailDeliveryFailedError` in the application layer; boundary rules pass.
- [ ] `ResendEmailSender` (`resend` package, 10 s timeout, logs only message id and outcome) with stubbed-client tests.
- [ ] `OutboxEmailSender` (git-ignored file) and `FakeEmailSender`, with tests.
- [ ] `send` returns the provider message id; `AppRuntime` picks the adapter from `EMAIL_PROVIDER` (resend / outbox under netlify dev / fail-closed); test for each case.
- [ ] Redaction backstop for `to`, `html`, `text`; env table updated.
