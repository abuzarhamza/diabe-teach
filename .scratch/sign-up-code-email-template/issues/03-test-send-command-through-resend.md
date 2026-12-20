# 03: A command that sends the sign-up code email through Resend to a test address

**What to build:** `npm run email:test-sign-up-code` renders the default template with a sample code and sends it through the existing Resend sender (the official `resend` package), reading `RESEND_API_KEY` and `EMAIL_FROM` from the shell. By default it sends to `delivered@resend.dev`; `--to <address>` sends to the owner's inbox. It prints the message id only, never the key, and says clearly what is missing when a variable is unset.

**Blocked by:** 01

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Unit test with a stubbed Resend client: the default recipient is `delivered@resend.dev`, `--to` overrides it, the template's subject, text and HTML are sent, and the key never appears in the output.
- [ ] A missing `RESEND_API_KEY` or `EMAIL_FROM` stops with a clear message and sends nothing.
- [ ] The deploy guide notes `onboarding@resend.dev` as a sender for testing before the domain is verified (it only delivers to the Resend account owner's address).
