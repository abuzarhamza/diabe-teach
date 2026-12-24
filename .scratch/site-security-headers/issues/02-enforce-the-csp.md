# 02: Enforce the Content-Security-Policy

**What to build:** The CSP from ticket 01 moves from `Content-Security-Policy-Report-Only` to the enforcing `Content-Security-Policy`, and the production doctor checks every security header on `/login`.

**Blocked by:** 01, merged and live on production with no CSP violations seen

**Status:** ready-for-agent (after 01 is live; merging stays with the owner)

**Spec:** `../spec.md`

- [ ] On production, read-only in Chrome: load Login, "Enter your code", the signed-out redirect from `/setup`, and the learner join screen. The console shows no report-only violation; Turnstile renders and issues a token. If anything is flagged, fix the policy first (spec: exact origins only).
- [ ] `netlify.toml`: rename the header to `Content-Security-Policy` (same value).
- [ ] Config test: the CSP is under the enforcing name and no report-only header remains.
- [ ] `verify-diabe-teach-prod` doctor: checks `/login` for the enforcing CSP (with `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` and `Permissions-Policy`.
- [ ] On a deploy preview: every screen above works, Turnstile issues a token, fonts load, no CSP errors in the console; a page on another origin cannot frame `/login`.
- [ ] After the owner merges: the doctor on production reports the headers and `DOCTOR HEALTHY`.
