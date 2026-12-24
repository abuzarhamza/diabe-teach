# 01: Security headers on every page, CSP in report-only mode

**What to build:** Every web page carries `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`, plus the spec's Content-Security-Policy sent as `Content-Security-Policy-Report-Only`, so nothing is blocked yet but every violation shows in the browser console.

**Blocked by:** none

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] `netlify.toml`: one `[[headers]]` block, `for = "/*"`, with the four headers and the report-only CSP exactly as in the spec.
- [ ] Config test parsing `netlify.toml` (`smol-toml`): every header present with its value; CSP directives exactly as listed; `frame-ancestors 'none'`; no `'unsafe-eval'`; no `'unsafe-inline'` in `script-src`; the CSP is under `Content-Security-Policy-Report-Only`.
- [ ] `npm run build:web`, full Vitest, lint and typecheck green.
- [ ] Locally with `npm run dev:local:web`: `curl -I` on `/` and `/login` shows the headers; in Chrome, Login, "Enter your code" and the learner join screen work, Turnstile renders (with the test site key), fonts load. Record every report-only violation in the console.
- [ ] On a deploy preview (read-only): the same checks; `/login` (served by the SPA fallback) carries the headers; `/api/health` is unchanged.
- [ ] Note under `## Comments` every violation seen and the source added for it (exact origin, no wildcards), or "none".
