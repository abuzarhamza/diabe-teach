# Routing guards

Teacher-only screens send a signed-out visitor to `/login` with the reason, unknown screens fall back to `/login`, and unknown API paths answer JSON, not an HTML page. All read-only.

## Sub-features

- `guard-setup` `/setup` signed out → `/login` with the `role="alert"` line "Sign in to continue." (and no Account Token in `localStorage` `cc-account-token-v1`).
- `guard-unknown` `/no-such-page` → `/login`, no alert.
- `guard-api-404` `GET /api/nope` → 404 `application/json` `{"code":"ROUTE_NOT_FOUND","message":"No API route matches this method and path."}`.
- `guard-other-teacher-routes` `/packs`, `/packs/new` behave like `/setup`.

## How to get to it (user POV)

- Type the address in the browser or follow an old bookmark.

## Driving it with Claude in Chrome + vprod

Preconditions: baseline (signed out). No guard is needed (only GET navigations), but installing it costs nothing.

- **/setup.** `navigate` to `<target>/setup`, then `const t0 = performance.now(); while (location.pathname !== '/login' && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 50)); ({ requested: '/setup', path: location.pathname, alert: document.querySelector('[role="alert"]')?.innerText ?? null, acct: localStorage.getItem('cc-account-token-v1') ? 'present' : 'absent' })` → `/login`, "Sign in to continue.", `absent`. Screenshot, look, keep.
- **Unknown route.** Same with `/no-such-page` → `/login`, `alert: null`.
- **API 404.** `navigate` to `<target>/api/nope`; `({ path: location.pathname, contentType: document.contentType, body: document.body.innerText })` → JSON body above; `read_network_requests` `/api/nope` shows GET 404. Record all three with `vprod record routing-guards …`.

## Gotchas

- `acct` must be named neutrally: the browser tool blanks result fields named like `token`.
- The alert is one-time: reload `/login` and it is gone.
- On the pre-flow production build, a POST to a route that did not exist yet (`/api/v1/accounts/sign-up/verify`) answered Netlify's HTML "Page not found" 404, not JSON (seen 2026-12-19). GET `/api/nope` was JSON on both builds.
