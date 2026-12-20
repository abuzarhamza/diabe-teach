# 02: Turn on the bot check on the live site

**What to build:** The live site enforces the bot check on `Teacher sign in` and `Create account`; previews use Cloudflare's test keys.

**Blocked by:** 01

**Status:** ready-for-human (needs the user's Cloudflare account and Netlify settings)

**Spec:** `../spec.md`

- [ ] Cloudflare Turnstile widget created for the production hostname and `*.netlify.app` previews; site key and secret key noted.
- [ ] Netlify Production: `TURNSTILE_SECRET_KEY` (secret, Functions scope) and `VITE_TURNSTILE_SITE_KEY` (build). Deploy Previews: Cloudflare's published test keys.
- [ ] On a deploy preview: the widget shows, sign-in works, a request with no token gets 400 `HUMAN_CHECK_FAILED`.
- [ ] On production: the same check once.
