# Spec: Sending transactional email (EmailSenderPort, Resend, local outbox)

**Status:** ready-for-agent

**Related specs:** `../sign-up-email-code/spec.md` (the first user of this), later password reset.

## Problem Statement

The API cannot send email. Proving that a teacher owns their email address, and later resetting a forgotten password, both need a message delivered to the teacher's inbox. Local development and tests must keep working with no email account, and the provider must be replaceable because free tiers change.

## Solution

An outbound port, `EmailSenderPort`, with three adapters: Resend for deployed sites (free tier), a local outbox file for `netlify dev` and BDD, and an in-memory fake for unit tests. `AppRuntime` picks the adapter from configuration and fails closed on a deployed site that has no email configured.

## User Stories

1. As the site owner, I want email sent through a free transactional service, so that the feature costs nothing at our size.
2. As the site owner, I want the provider behind a port, so that I can switch providers without touching the domain or use cases.
3. As the site owner, I want a deployed site with no email configured to refuse email-dependent actions clearly, so that nothing silently fails.
4. As a developer, I want `dev:local` to need no email account, so that local work stays offline.
5. As a developer running BDD, I want sent messages written to a local outbox file, so that tests can read links from them.
6. As a developer writing unit tests, I want an in-memory sender, so that tests assert on what was sent.
7. As the site owner, I want message bodies and recipients kept out of logs, so that emails and links do not leak.
8. As the site owner, I want sends to time out and report failure, so that a slow provider does not hang a request.
9. As the site owner, I want a plain-text and an HTML body in every message, so that it reads well in every mail client.

## Implementation Decisions

- Port: `EmailSenderPort.send({ to, subject, text, html }): Promise<{ messageId: string }>` (the caller stores the provider's message id), in `src/application/ports/outbound/`. Errors surface as one domain-neutral `EmailDeliveryFailedError`.
- `ResendEmailSender`: the `resend` npm package (npm-first, ADR-0005); `RESEND_API_KEY` and `EMAIL_FROM` (for example `Concept Chain <no-reply@your-domain>`); a 10 s timeout; logs only the provider message id and outcome.
- `OutboxEmailSender`: appends one JSON line per message to `.netlify/dev-outbox.jsonl` (git-ignored), never sends; used under `netlify dev` when no Resend key is set.
- `FakeEmailSender`: keeps messages in memory for handler and unit tests.
- `AppRuntime`: `EMAIL_PROVIDER` picks the adapter (`resend` today; a new provider is one new adapter plus one case), the same way `DATABASE_PROVIDER` picks the store. Under `netlify dev` the outbox is always used. With no `EMAIL_PROVIDER` on a deployed site, a sender that throws a configuration error, so email-dependent use cases fail closed.
- Pino redaction gains `to`, `html`, `text` keys as a backstop; call sites never pass them.
- Env table in `docs/agents/api-architecture.md` lists `RESEND_API_KEY` and `EMAIL_FROM`.
- (2026-12-19) The sign-up code email's content now comes from an injected template port (`SignUpCodeEmailTemplatePort`, `.scratch/sign-up-code-email-template/`); `EmailSenderPort` is unchanged and only sends what the use case hands it.

## Testing Decisions

- Adapter test for `ResendEmailSender` with the `resend` client stubbed: success, provider error, timeout.
- `OutboxEmailSender` test writes and reads back a message in a temp folder.
- `AppRuntime` test: adapter choice for each configuration, and the fail-closed sender.

## Out of Scope

- The sign-up code flow itself (`../sign-up-email-code/`).
- Bulk or marketing email, bounce handling, unsubscribe lists.

## Further Notes

- Free tiers as of 2026-12-18: [Resend](https://resend.com/pricing.md) 3,000 emails/month and 100/day, one verified domain; [Brevo](https://help.brevo.com/hc/en-us/articles/208580669) 300/day with a "Sent with Brevo" footer and no domain needed (a possible second adapter).
- Tickets: `issues/01` (build), `issues/02` (Resend account and domain, needs the user).
