# 14: Serve the SPA from Netlify alongside `/api/v1/*`

**Status:** done (2026-12-18, branch `feat/netlify-spa-deploy`)
**Blocked by:** 01 (done, satisfied); the `VITE_API_KEY` decision below (decided: production runs with `API_KEY` unset)

**What to build:** Netlify `publish = "web/dist"`, build runs `npm run build:web`, SPA fallback so `/login`, `/sessions/:id` etc. render `index.html`.

- `tests/adapters/netlify-toml-redirects.test.ts` refuses any redirect `from` `/api/v1` or `/api/v1/*`. Every API function routes itself by its own `config.path` and `method`. So the SPA fallback must not catch API paths: an unknown `/api/v1/...` path must still answer from the functions (a JSON 404), never with `index.html`. Check this under `netlify dev`.
- **Open decision (needs the user):** the HTTP client sends `x-api-key` from `VITE_API_KEY`. Vite copies every `VITE_*` value into the built JavaScript, so a production build with it set publishes the key to every visitor (`web/README.md`). Decide how production authenticates the browser before this ships (for example: no API key on the routes the browser calls, or another scheme).

## Acceptance criteria
- [x] Deep-link reload of `/sessions/:id` works under `netlify dev`.
- [x] Existing redirect-guard test still passes.
- [x] An unknown `/api/v1/...` path returns JSON, not the SPA page.
- [x] The production bundle contains no API key, or the user has accepted the chosen approach.

## Comments

### 2026-12-18: done

- `netlify.toml`: build runs `npm run typecheck && npm ci --prefix web && npm run build:web`, publishes `web/dist`. Two redirects after the functions: `/api/*` to `/_errors/api-not-found.json` with status 404 (`web/public/_errors/`), then the SPA fallback `/*` to `/index.html` (200, not forced). The `/api/*` rule is not an `/api/v1` route redirect, so `netlify-toml-redirects.test.ts` still passes.
- Browser API key: decided with the user that production runs with `API_KEY` unset (routes stay protected by Capability and Account Tokens, ADR-0007). `web/build-guards.ts` makes a Netlify build fail if `VITE_API_KEY` is set.
- `npm run dev:local:web` builds `web/` and runs `dev:local` with `--dir web/dist` and the API key check off, so the production routing can be checked on one origin.
- Checked under `npm run dev:local:web`: `GET /api/health`, `/api/v1/packs`, `/api/v1/packs/diabe-teach` 200 JSON; `/api/v1/packs/does-not-exist` 404 `PACK_NOT_FOUND`; `/api/v1/no-such-route` 404 `ROUTE_NOT_FOUND` JSON; `DELETE /api/v1/packs` 404 text "Method Not Allowed" (netlify dev answers a known path with the wrong method itself; recheck on the deploy preview); `/`, `/login`, `/sessions/abc123`, `/packs/diabe-teach` 200 `index.html`; `/assets/*.js` 200 JavaScript; `POST /mcp` reaches the MCP function. The built bundle contains no API key.
- `dev:local` (publish `.`) unchanged: teacher-account and solo-session BDD features pass, the prototype page loads.
