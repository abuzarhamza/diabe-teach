# 02: Turn on the bot check on the live site

**What to build:** The live site checks for a person on `Teacher sign in`, `Create account` and `Send the code again`; previews use Cloudflare's test keys.

**Blocked by:** 01 (this spec) and `../../teacher-bot-check-web/issues/01`

**Status:** ready-for-human (needs the owner's Cloudflare account and Netlify settings)

**Spec:** `../spec.md`

- [ ] Cloudflare dashboard → Turnstile → Add widget: hostname `conceptchainedu.netlify.app` (and any custom domain), mode "Managed". Note the site key and secret key.
- [ ] Netlify, Production context: `TURNSTILE_SECRET_KEY` (secret, Functions scope) and `VITE_TURNSTILE_SITE_KEY` (Builds scope). Set both together: the secret without the site key locks every teacher out.
- [ ] Netlify, Deploy Previews context: the test pair `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA` and `VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA`.
- [ ] On a deploy preview: the widget shows, sign-in works, a request with no token gets 400 `HUMAN_CHECK_FAILED`.
- [ ] Redeploy production; on production: sign in once, and `curl` sign-in with no token gets 400 `HUMAN_CHECK_FAILED`.
