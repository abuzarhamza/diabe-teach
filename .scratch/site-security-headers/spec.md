# Spec: Security headers on the web pages (CSP, framing, basic headers)

**Status:** ready-for-agent

**Scope:** the React web app's pages, served as static files by Netlify (`web/dist`, headers set in `netlify.toml`). Not the API: Netlify does not apply `netlify.toml` header rules to responses from functions, so API headers are a separate spec (see `../api-noindex-header/spec.md` for that pattern).

**Source:** security audit of https://conceptchainedu.netlify.app on 2026-12-23, findings 1, 2 and 5. The pages sent only `Strict-Transport-Security`; no other security header.

## Problem Statement

The site's pages send no Content-Security-Policy, no framing rule and none of the basic browser security headers.

- **No CSP (finding 1, medium).** The signed-in teacher's Account Token (valid 12 hours) is kept in `localStorage`. Any script that ever ran on the page, through a bad dependency or a future XSS bug, could read it and send it anywhere. Nothing limits which scripts may run or where the page may send data.
- **Framing (finding 2, medium).** Any other website can load the Login page inside an invisible frame and trick a teacher into clicking on it (clickjacking).
- **Basic headers (finding 5, low).** No `X-Content-Type-Options`, `Referrer-Policy` or `Permissions-Policy`.

## Solution

One `[[headers]]` block in `netlify.toml` gives every page:

1. a Content-Security-Policy that lets scripts load only from the site itself and Cloudflare Turnstile, styles and fonts only from the site and Google Fonts, and data go only to the site's own API;
2. `frame-ancestors 'none'` and `X-Frame-Options: DENY`, so no other site can frame the pages;
3. `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and a `Permissions-Policy` that turns off camera, microphone, location, payment and USB.

The CSP ships in **report-only mode first** (`Content-Security-Policy-Report-Only`): browsers log what it *would* block but block nothing. After checking a deploy preview and production show no violations, a second change switches it to the enforcing `Content-Security-Policy`. The other headers are safe to enforce at once.

## User Stories

1. As a teacher, I want the site to refuse to run scripts from unknown places, so that a bug or a bad package cannot steal my sign-in.
2. As a teacher, I want the site to send my data only to its own server, so that an injected script cannot post my token elsewhere.
3. As a teacher, I want no other website to be able to frame the Login page, so that I cannot be tricked into clicking something hidden.
4. As a teacher, I want Turnstile, the fonts and every screen to keep working, so that the new protection does not break sign-in or the game.
5. As a learner joining with a room code, I want the join screen to keep working, so that the change is invisible to me.
6. As the site owner, I want the policy tried in report-only mode first, so that a missed source shows up as a console warning, not a broken page.
7. As the site owner, I want the headers in one place in `netlify.toml`, so that every page, including the app's fallback for `/login`, `/setup` and other routes, gets them.
8. As the site owner, I want the browser not to guess file types, so that a file is never run as something it is not.
9. As the site owner, I want links to other sites to send only the site's address, not the full page path, so that page details do not leak.
10. As the site owner, I want camera, microphone, location, payment and USB turned off for the pages, so that nothing on the page can ask for them.
11. As a developer, I want a test that reads `netlify.toml` and checks every header, so that a later edit cannot silently drop one.
12. As a developer, I want the production doctor to check the headers, so that a deploy without them is caught.

## Implementation Decisions

**Where:** a `[[headers]]` block for `for = "/*"` in `netlify.toml`. Netlify matches header rules against the requested path, so the SPA fallback (`/login` served by `/index.html`) gets them too; this must be confirmed on a deploy preview. Function responses (`/api/*`, `/mcp`) do not get them, by Netlify's design.

**The policy** (one line in the file; shown here one directive per line):

```
default-src 'self';
script-src 'self' https://challenges.cloudflare.com;
style-src 'self' https://fonts.googleapis.com;
font-src 'self' https://fonts.gstatic.com;
img-src 'self' data:;
connect-src 'self';
frame-src https://challenges.cloudflare.com;
frame-ancestors 'none';
base-uri 'self';
form-action 'self';
object-src 'none';
upgrade-insecure-requests
```

- `script-src`: the Vite bundle and Netlify's injected `/.netlify/scripts/hud` (both same-origin), and Turnstile's `api.js`. The built `index.html` has no inline script, so no `'unsafe-inline'`.
- `frame-src`: Turnstile draws its check in an iframe from `challenges.cloudflare.com` (Cloudflare's documented CSP for Turnstile).
- `style-src` / `font-src`: the Google Fonts stylesheet and font files linked from `index.html`.
- `connect-src 'self'`: the web app calls only its own `/api/v1/*`.
- `style-src` has no `'unsafe-inline'`. The bundle contains code that can create `<style>` elements at runtime (from a dependency). If report-only mode shows `style-src` violations, add the narrowest fix (a hash, or `'unsafe-inline'` for styles only, never for scripts) and note why.
- Anything report-only mode flags that the page really needs (for example a request Netlify's injected script makes) is added by exact origin, never by a wildcard.

**The other headers** (enforced from the first change):

| Header | Value |
|---|---|
| `X-Frame-Options` | `DENY` (older browsers; `frame-ancestors` covers new ones) |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |

**Report-only, then enforce:** ticket 01 sends the policy as `Content-Security-Policy-Report-Only` (no `report-uri`: violations appear in the browser console, which is enough for one small site). Ticket 02 renames it to `Content-Security-Policy` once a deploy preview and production show no violations on every screen.

**Local runs:** `netlify dev` (`npm run dev:local:web`) applies `netlify.toml` headers, so the policy is exercised locally. The Vite dev server (`npm run dev:web`, port 5173) does not, and its hot reload would not pass the policy anyway; that is expected.

## Testing Decisions

- **Config test** (prior art: `tests/adapters/netlify-spa-hosting.test.ts`, `tests/adapters/netlify-toml-redirects.test.ts`; parse with `smol-toml`): `netlify.toml` has one `[[headers]]` block for `/*` with every header above. The CSP, parsed into directives, has exactly the sources listed, has `frame-ancestors 'none'`, has no `'unsafe-eval'`, and no `'unsafe-inline'` in `script-src`. A second assertion pins which header name carries the CSP (`-Report-Only` in ticket 01, the enforcing name in ticket 02).
- **Browser check on a deploy preview**, read-only (Chrome): load `/login`, `/verify-email`, `/setup` (signed out, which redirects to Login) and the learner join screen. Confirm the headers with `curl -I` on `/` and `/login`, the Turnstile widget renders and issues a token, the fonts load, and the console shows no CSP violation. A test page in another origin that frames `/login` shows it refused.
- **Production doctor:** `.agents/skills/verify-diabe-teach-prod` gets a check that `/login` carries each header (and later the enforcing CSP).
- The full Vitest run and `npm run build:web` stay green; no web code changes.

## Out of Scope

- API and MCP response headers (functions are not covered by `netlify.toml`; the API already sends `nosniff`).
- Moving the Account Token out of `localStorage` (finding 7), account enumeration and lockout (findings 3 and 4), self-hosting the fonts (finding 8), `security.txt` (finding 9; see `../crawler-agent-guidance/spec.md`).
- A CSP violation-report endpoint.

## Further Notes

- [Netlify custom headers](https://docs.netlify.com/manage/routing/headers/): rules in `netlify.toml`, matched by path; not applied to function responses.
- [Cloudflare Turnstile CSP](https://developers.cloudflare.com/turnstile/reference/content-security-policy/): `script-src` and `frame-src` for `https://challenges.cloudflare.com`.
- [MDN: Content-Security-Policy-Report-Only](https://developer.mozilla.org/docs/Web/HTTP/Headers/Content-Security-Policy-Report-Only).
- Tickets: `issues/01` (headers, CSP in report-only), `issues/02` (enforce the CSP; after 01 is live).
