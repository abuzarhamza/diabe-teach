# 02: Resend account and sending domain

**What to build:** A Resend account with a verified sending domain, and its key in Netlify, so the live site can deliver email.

**Blocked by:** 01

**Status:** ready-for-human (needs the user's Resend account, Cloudflare DNS and Netlify settings)

**Spec:** `../spec.md`

- [ ] Resend account created; sending domain added; SPF and DKIM records added in Cloudflare DNS (DNS only); domain shows verified.
- [ ] API key created with sending access only.
- [ ] Netlify Production: `RESEND_API_KEY` (secret, Functions scope) and `EMAIL_FROM`. Deploy Previews: the same, or none (then previews fail closed).
- [ ] A test send to an inbox the user controls arrives and is not marked as spam.
