# API health and headers

The deployed API answers its health check, the site is served with HSTS, the browser bundle carries no API key, and (when the email-code flow is deployed) the sign-up confirm and resend routes exist and refuse an empty body before touching the database.

## Sub-features

- `api-health` `GET /api/health` → 200 `{"status":"ok"}`.
- `api-hsts` `strict-transport-security: max-age=31536000; includeSubDomains; preload` on `/login`.
- `api-no-key` no `/assets/*.js` loaded by `/login` contains `x-api-key` or `VITE_API_KEY`.
- `api-404-json` `GET /api/nope` → 404 JSON `ROUTE_NOT_FOUND`.
- `api-signup-routes` `POST {}` to `/api/v1/accounts/sign-up/verify` and `/resend` → 400 `INVALID_REQUEST_BODY` ("'email' is required"); skipped as not deployed yet when the bundle lacks the flow.

## How to get to it (user POV)

- Not a screen: what the browser and monitoring see on every visit.

## Driving it with Claude in Chrome + vprod

Preconditions: `vprod target <url>`.

- **All at once.** `vprod doctor` → each line `OK`, the two probe lines `OK` or `SKIP … not deployed yet`, `DOCTOR HEALTHY`; `doctor.json` holds statuses, HSTS value and bundle names.
- **Single probes with evidence.** `vprod probe api-health-and-headers health GET /api/health --expect 200`; `vprod probe api-health-and-headers verify-empty-body POST /api/v1/accounts/sign-up/verify --json '{}' --expect 400 --expect-code INVALID_REQUEST_BODY`; same for `resend`.
- **Refusal proof (optional).** `vprod probe x y POST /api/v1/accounts/sign-up --json '{}'` on a read-only target → `refusing POST … (read-only)`, exit 2, nothing sent.

## Gotchas

- Only `{}` is allowed: `--json '{"email":"…"}'` on verify or resend is refused by the helper, because a well-shaped body reaches the database (and resend sends an email).
- The probes run only when the bundle shows the flow; on an older build the routes are absent and Netlify answers HTML 404.
