# Spec: Sign-up code email template, injected into the use cases (API)

**Status:** ready-for-agent

**Scope:** the API only (`src/`, `netlify/functions`, `scripts/`). Builds on `../sign-up-email-code/spec.md` (ADR-0011) and `../transactional-email/spec.md`. The React screens are not touched.

## Problem Statement

The email that carries a sign-up code is plain: one sentence of HTML with the code in bold, written inside a static helper that `StartSignUp` and `ResendSignUpCode` call directly. Its words and look cannot be changed, translated or swapped without editing the use cases, tests cannot hand the use cases a different email, and nothing lets the site owner see the real email arrive through Resend before teachers do.

## Solution

1. A **sign-up code email template** becomes an outbound port. The use cases receive it by injection, the same way they receive the email sender, and only ask it for the subject, plain text and HTML of one email.
2. The default template is a clean, branded email: the site name, the 8-character code large and easy to copy, how long it works, a button to the "Enter your code" screen, and "If you did not ask for this, ignore this email." It works in every common mail app, light or dark, with no images and no tracking.
3. Sending stays with the existing `ResendEmailSender` (the official `resend` package), configured by `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM`.
4. A small command sends the real template through Resend to a test address, so the owner can see the email before launch.

## User Stories

1. As a teacher, I want the email to say clearly that it is from Concept Chain, so that I trust it and do not delete it.
2. As a teacher, I want the code shown large and on its own, so that I can read and copy it at a glance.
3. As a teacher, I want the code in a monospace style without 0, O, 1 or I, so that I cannot mistake one character for another.
4. As a teacher, I want the subject to say it is my sign-up code, so that I can find it in a busy inbox.
5. As a teacher, I want the preview line in my inbox to say what the email is, so that I know it is the code before I open it.
6. As a teacher, I want a button that opens the "Enter your code" screen, so that I do not have to find the site again.
7. As a teacher, I want the email to say the code works for 30 days, so that I know I can finish later.
8. As a teacher, I want the email to tell me to ignore it if I did not ask, so that I am not worried by an email I did not expect.
9. As a teacher reading on a phone, I want the email to fit the screen, so that I do not zoom or scroll sideways.
10. As a teacher using dark mode, I want the email readable, so that the code is not dark on dark.
11. As a teacher whose mail app shows only plain text, I want a plain-text version with the same words and the code, so that I can still sign up.
12. As a teacher using a screen reader, I want the email to read in a sensible order with a real language and title, so that I hear the code clearly.
13. As a teacher, I want no images or tracking pixels, so that the email opens fast and does not report on me.
14. As a teacher who asks for the code again, I want the same template with the same code, so that the second email matches the first.
15. As the site owner, I want the template separate from the use cases, so that I can change its words or look without touching sign-up rules.
16. As the site owner, I want the template injected into the use cases, so that a different template (another language, a new brand) can be swapped in at one place.
17. As the site owner, I want the template to work the same on MongoDB and PostgreSQL, so that `DATABASE_PROVIDER` stays a free choice.
18. As the site owner, I want the button to link to this site's own address, so that preview and production emails each open their own site.
19. As the site owner, I want no email address, code or token in the button's link, so that links in mail logs reveal nothing.
20. As the site owner, I want everything put into the HTML escaped, so that an odd value can never inject markup.
21. As the site owner, I want sending to stay on the official `resend` package, so that I use the provider's supported client.
22. As the site owner, I want the Resend key only in an environment variable, never in code, so that it cannot leak through the repository.
23. As the site owner, I want a command that sends the real template through Resend to a test address, so that I see the real email before teachers do.
24. As the site owner, I want that command to default to Resend's safe test recipient, so that a test never emails a stranger.
25. As the site owner, I want to know I can test with Resend's shared sender before my domain is verified, so that I can try email on day one.
26. As the site owner, I want the code, email and password still never logged, so that logs stay safe to share.
27. As a developer, I want the local outbox to record the same subject, text and HTML the template makes, so that I can open the HTML and see the email under `netlify dev`.
28. As a developer, I want use-case tests to pass a simple fake template, so that sign-up tests check sign-up rules, not email wording.
29. As a developer, I want one test file for the template itself, so that wording and safety checks live in one place.
30. As a developer, I want the BDD teacher journey to keep finding the code in the outbox, so that end-to-end tests still pass unchanged.

## Implementation Decisions

**Port (application layer)**

- New outbound port **`SignUpCodeEmailTemplatePort`** with one method, `render(input)`, returning the content of one email without its recipient: `{ subject, text, html }`. The input is `{ code, validForDays }`: the plain 8-character code and the Pending Sign-up's lifetime (30). The use cases add `to` and hand the result to `EmailSenderPort.send`.
- `EmailSenderPort`, `EmailMessage` and `EmailSent` do not change.

**Use cases**

- `StartSignUp` and `ResendSignUpCode` take a new dependency, `signUpCodeEmailTemplate`, next to `emailSender`. They no longer call a static helper for the email's content.
- The shared send step (send, and on `EmailDeliveryFailedError` log `"sign-up code not sent"` with the error code only, then rethrow) stays in one application service. It now takes the template instead of composing the email itself. Behaviour is otherwise unchanged: 503 `EMAIL_NOT_SENT`, the message id stored, the re-send limits.

**Default template (outbound adapter)**

- `ConceptChainSignUpCodeEmailTemplate` implements the port. Constructor options: `siteName` (default "Concept Chain") and `siteUrl` (the site's own address).
- Subject: "Your Concept Chain sign-up code". The preview text (a hidden line at the top of the HTML): "Your code is ready. It works for 30 days."
- HTML: one centred column at most 480 px wide, built from tables with inline styles (mail apps strip `<style>` blocks and modern layout). It has `lang="en"`, a `<title>`, and `color-scheme: light dark` with colours readable in both. The order is: the site name as text (no logo image), "Your sign-up code", the code in a large monospace box with letter spacing, "It works for 30 days, until you use it.", a button "Enter your code" linking to `siteUrl` + `/verify-email`, then "If you did not ask for this, ignore this email." in small text.
- Plain text: the same sentences and the code on its own line, then the link.
- Every value put into the HTML is HTML-escaped. The code is shown exactly as stored (8 capitals and digits, never split), so a copy-paste works.
- No images, no remote fonts, no tracking pixels, no query string on the link. No email, code or token is ever in the URL.

**Wiring (`AppRuntime`)**

- `AppRuntime` builds the default template once and passes it to both use cases.
- `siteUrl` comes from Netlify's built-in `URL` variable (the site's main address, set on every deploy), or `SITE_URL` when set (custom domain). Under `netlify dev` it is `http://localhost:8888`. A deployed site with neither falls back to sending the email without the button (text and code only), never a broken link.
- Email sending is unchanged: `EMAIL_PROVIDER=resend` makes a `ResendEmailSender` with `new Resend(RESEND_API_KEY)` (the official `resend` package, as in Resend's own example) and `EMAIL_FROM`. Under `netlify dev` the outbox sender is used. The key is never written in code.

**Test-send command**

- `npm run email:test-sign-up-code`: renders the default template with a sample code and sends it through `ResendEmailSender`. It reads `RESEND_API_KEY` and `EMAIL_FROM` from the shell environment.
  - The recipient defaults to `delivered@resend.dev` (Resend's test address, which accepts and discards the message); `--to <address>` sends to the owner's own inbox.
  - It prints only the message id, never the key.
- Before a domain is verified, `EMAIL_FROM` can be `Concept Chain <onboarding@resend.dev>`. Resend's shared sender only delivers to the Resend account owner's own address, which is enough to see the email. Production needs a verified domain (`../transactional-email/issues/02`).

**Docs**

- The transactional-email spec and the sign-up ADR-0011 note that the email's content comes from an injected template port. `.env.dev.yaml.example` lists `SITE_URL` (optional).

## Testing Decisions

- Good tests check what a teacher or the email service receives, not how the template is built.
- **Template tests** (one file, the template alone):
  - the subject;
  - the code appears in both the text and the HTML, unsplit;
  - "30 days" and the ignore sentence appear;
  - the button links to `siteUrl` + `/verify-email` with no query string;
  - no `<img>`, no `<style>` block, no remote URL other than the button;
  - `lang` and `<title>` are present;
  - a `siteName` containing `<` and `&` is escaped;
  - with no `siteUrl` there is no button and no broken link.
- **Use-case and handler tests** (prior art: `tests/functions/instructor-accounts.test.ts` with `FakeEmailSender`): sign-up and resend send exactly what the injected template returned, addressed to the Pending Sign-up's email. A fake template that returns fixed content proves the injection. All existing answers (202, 409, 429, 503, message id stored, nothing sensitive logged) stay green.
- **AppRuntime test** (prior art: `tests/app-runtime-sign-up-code-secret.test.ts`): `siteUrl` from `URL`, `SITE_URL` winning, the `netlify dev` default, and the no-address fallback.
- **Outbox:** the local outbox line carries the template's HTML. The BDD `teacher-account-journey.feature` runs unchanged on `dev:local` and `dev:local:postgres`. It finds the code with "sign-up code is XXXXXXXX", so the plain text keeps that sentence.
- **Test-send command:** a unit test with a stubbed Resend client: the default recipient is `delivered@resend.dev`, `--to` overrides it, and the key is never printed. The real send is a manual check by the owner.

## Out of Scope

- Changing the email provider or the `EmailSenderPort` contract.
- Other emails (password reset, email change): they can follow the same template-port pattern later.
- Translations: the port allows them; only English is built.
- A logo image, custom fonts, or an HTML email framework (MJML, React Email): plain tables and inline styles are enough for one email.
- Delivered/bounced webhooks.
- The React screens.

## Further Notes

- The pasted Resend example (`new Resend(key)`, `resend.emails.send({ from, to, subject, html })`) is what `ResendEmailSender` already does, adding `text`, a 10-second timeout, and `EmailDeliveryFailedError` on any failure. The key must come from `RESEND_API_KEY`, never be written in code as in the example.
- Free tier at launch: Resend 100 emails a day. One sign-up is about one email.
- Tickets: `issues/01`–`04` (01 first; 02 and 03 after 01 in any order; 04 needs the owner).
