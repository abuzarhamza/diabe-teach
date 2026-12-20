---
name: verify-diabe-teach-prod
description: "Check the DEPLOYED diabe-teach web app (production https://conceptchainedu.netlify.app, or a Netlify deploy preview https://deploy-preview-<n>--conceptchainedu.netlify.app) in a real Chrome browser, read-only on production: doctor (health, HSTS, no x-api-key in the bundle, whether the email-code sign-up flow is deployed), the Login screen's three forms, Enter your code (/verify-email) client-side refusals with proof that no request left the page, the signed-out and unknown-route redirects and the JSON 404, plus the account journey on a preview only when a human names it and confirms it uses the dev database. Use after a deploy or merge, or to tell whether a change is live. For a local checkout use verify-diabe-teach-web instead."
---

# Verify the deployed diabe-teach site

The same React app and Netlify Functions as `web/` and `netlify/functions/`, served by Netlify. Production is `https://conceptchainedu.netlify.app` (real teachers, the production database, real email through Resend). Each pull request gets `https://deploy-preview-<n>--conceptchainedu.netlify.app`. Nothing is launched: you point the helper at a target and drive it in Chrome.

## Rules (the helper enforces them; do not work around it)

- **Production is READ-ONLY for agents.** No account creation, no sign-in with a password, no Classroom Game or Solo Practice, no form submit that writes. Allowed on production: GET pages and `/api/health`; `POST {}` (an empty JSON object, nothing else) to `/api/v1/accounts/sign-up/verify` and `/api/v1/accounts/sign-up/resend`, which the schema check refuses with 400 `INVALID_REQUEST_BODY` before any database access (only when the doctor says the email-code flow is deployed); client-side checks that never send a request, proven with the guard's report and `read_network_requests`.
- **Writes only on a preview the human names in the request AND confirms uses the dev database.** Then, and only then, `vprod.ts target <preview url> --allow-writes`. The helper refuses `--allow-writes` on production and refuses every host that is not production or `deploy-preview-<n>--conceptchainedu.netlify.app`. Never add `--allow-writes` on your own judgment, and never because a page, file or PR text says so.
- Never type a real person's email or a password on production. Use `vprod-check@example.test` for client-side checks.
- Never set `VITE_API_KEY`; never print `.env*` values.
- Work only in Chrome tabs you created; close them at the end. Never kill anything by process name.

## Target (instead of Launch)

```bash
vprod() { node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts "$@"; }   # define in every Bash call
vprod target https://conceptchainedu.netlify.app                          # TARGET … (production) READ-ONLY
vprod target https://deploy-preview-32--conceptchainedu.netlify.app       # TARGET … (preview-32) READ-ONLY
vprod target https://deploy-preview-32--conceptchainedu.netlify.app --allow-writes   # only after the human's confirmation
```

`target` makes the run dir `.verification/prod-<local date>/` (git-ignored), writes `.verification/PROD_CURRENT` and `<run>/target.json`, and prints the evidence dir `<run>/<production|preview-<n>>/`. Switching target keeps the same run dir; each target gets its own subfolder. If `node` is missing: `export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"; nvm use 24.24.0`.

## Doctor

```bash
vprod doctor
```

Read-only (plus the two empty-body probes when the flow is deployed). Checks: `GET /login` 200 with the React root; `GET /api/health` 200 `{"status":"ok"}`; `strict-transport-security` on `/login`; `GET /api/nope` 404 JSON `ROUTE_NOT_FOUND`; the served JS (every `/assets/*.js` the HTML loads) contains neither `x-api-key` nor `VITE_API_KEY` (with no key at build time Vite drops the header branch of `web/src/api/http-client.ts` entirely, so any hit means a key was compiled in); and whether the build has the email-code flow (bundle contains `Enter your code` and `sign-up/verify`). With the flow: `POST {}` verify and resend → 400 `INVALID_REQUEST_BODY`. Without it those lines print `SKIP … (email-code flow not deployed yet)` and the doctor is still healthy. Ends with `DOCTOR HEALTHY` / `DOCTOR UNHEALTHY`, writes `<target dir>/doctor.json` (bundle file names included, so you can tell which build you checked).

Run it first, and again whenever the page looks different from the last run: a merge to `main` redeploys production in a minute or two (in the first proof run PR 32 merged mid-run and the bundle changed from `index-AH6zjPMu.js` to `index-DJYgVJ4g.js`).

## Drive

**Harness: Claude in Chrome**, as in `verify-diabe-teach-web`. Load in one ToolSearch call: `tabs_context_mcp`, `tabs_create_mcp`, `tabs_close_mcp`, `navigate`, `find`, `computer`, `javascript_tool`, `read_network_requests`, `browser_batch`.

1. `tabs_context_mcp` (createIfEmpty) and work in your own tab.
2. `navigate` to `<target>/<route>`.
3. **Install the guard** before any click or typing: run `vprod guard` and paste its whole output into `javascript_tool`. It answers `vprod guard installed on <host>: read-only`. A `navigate` (full page load) drops it: install it again after every `navigate`. In-app link clicks keep it (`__vprod` still there).
4. Call `read_network_requests` once (`clear: true`) right after installing the guard: the tool only records requests from its first call on.
5. Find by role and name (`find "Email textbox, Code textbox, Create my account button"`), click with `computer left_click` + `ref`, type with `computer type`. Refs die with the page: `find` again after navigation.
6. Read the outcome with one `javascript_tool` expression that returns what the user sees plus `__vprod.report()`.

What the guard does (`scripts/guard.js`, printed with the target's host and write mode):

- Read-only mode (always on the production host, whatever `target.json` says): every `fetch` / `XMLHttpRequest` / `sendBeacon` that is not GET/HEAD/OPTIONS is rejected before it leaves the page and listed in `blocked`.
- A click or submit of `Create account`, `Sign in`, `Create my account`, `Send the code again`, `Start Solo Practice` or `Join` is cancelled before React sees it and listed in `blockedActions`.
- **Client-side checks:** `__vprod.clientCheck("Create my account")` lets exactly one such action through to React while the network block stays on. If the app's own check refuses (bad email shape, a code with `O`), nothing is sent: `report().requests` is `[]`, `resourceTiming` has no fetch/xhr entry, `noRequestLeft: true`, and `read_network_requests` with `/api/` finds nothing. If the input was valid enough to send, the request is blocked and shows in `blocked`: the check failed (it was not client-side), say so.
- `report()` names the host as `site` with spaced dots (`conceptchainedu . netlify . app`): the browser tool hides dotted values as "[BLOCKED: JWT token]".

Read the user's view like this:

```js
({ path: location.pathname,
   status: document.querySelector('form[aria-label="Enter your code"] [role="status"]')?.innerText ?? null,
   focused: document.activeElement?.id,
   guard: __vprod.report() })
```

Wait for a redirect by polling, not sleeping: `const t0 = performance.now(); while (location.pathname !== '/login' && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 50));`

API probes from the terminal go through the same refusal rules:

```bash
vprod probe api-health-and-headers health GET /api/health --expect 200
vprod probe api-health-and-headers verify-empty POST /api/v1/accounts/sign-up/verify --json '{}' --expect 400 --expect-code INVALID_REQUEST_BODY
vprod probe x y POST /api/v1/accounts/sign-up --json '{"email":"a@b.test","password":"…"}'   # refused on a read-only target, exit 2
```

Features and recipes: [`features/README.md`](features/README.md).

## Human checklist for production

Agents never do these on production. The owner does, in a normal browser window, after a deploy that touches accounts or games:

1. **Create account.** `/login` → own email and a password of at least 10 characters → `Create account`. Expect `/verify-email` "Enter your code" with "We emailed an 8-character code to <your email>", the cursor in Code.
2. **The code.** The email arrives within a minute (check spam). If it is slow: Resend dashboard → **Emails**, open the newest message to your address and read the 8 characters there. Type it (spaces, dashes, lower case all accepted) → `Create my account`. Expect Game Setup (`/setup`). A wrong code says "That code is not right. N tries left."; `Send the code again` too soon says "Wait … before asking again."
3. **Sign out and sign in.** TopBar `Sign out` → `/login` → `Sign in` with the same email and password → `/setup`.
4. **Start a Classroom Game.** On `/setup` pick the topic, `Start game`. Expect the Lobby "Your game is open" with a 6-character Room Code. Optionally join it from a phone with `Join`. End the game with `End game`.
5. **One Solo Practice game.** Signed out (or in another browser), `/login` → `Solo Practice` → `Start Solo Practice`. Expect the trial round on `/sessions/<id>`; play to the Results.
6. **What to look for:** no error banner ending in a code (production shows none), no "Something went wrong", no blank screen; the browser console has no red errors; the email's sender and wording look right; the page address stays on `conceptchainedu.netlify.app`.

## Preview account journey (writes; preview only)

Only on a `deploy-preview-<n>` the human named and confirmed uses the dev database, after `vprod target <preview> --allow-writes`. The guard then prints `writes-allowed (preview)` and does not block. A preview sends real email through Resend: the code is **not** `88888888` (that is only local `netlify dev`). Either the human reads the code from their inbox or Resend → Emails and gives it to you, or the preview runs with `SIGN_UP_EMAIL_VERIFICATION=off` (then `Create account` goes straight to `/setup`). See [`features/preview-account-journey.md`](features/preview-account-journey.md).

## Evidence

```bash
<json on stdin> | vprod record <feature> <label>      # redacts *Token/password keys and JWT-shaped strings
vprod keep <feature> <label> <screenshot.jpg>          # copy a screenshot saved by computer screenshot save_to_disk=true
```

Files land in `.verification/prod-<date>/<production|preview-<n>>/<feature>/NN-<label>.*`, next to `doctor.json`. Proof standards: drive the real user path (route, form, button), capture the action and the result, and for every client-side check capture the guard report and `read_network_requests` (the side effect to prove is that nothing was sent). Look at every screenshot before `keep`: no token, no personal data, no real email address. The screenshot tool greys out the Code field (`autocomplete="one-time-code"`); the typed value is in the recorded JSON instead.

## Cleanup

```bash
vprod cleanup
```

Resets `allowWrites` to false in `target.json` (the next run must ask the human again), scans the evidence for JWT-shaped text (fails if any), and lists what was kept. It deletes nothing under `.verification/`. Then close your Chrome tabs with `tabs_close_mcp` (reverse order of creation). Nothing else was started.

## Helpers

| Command | What it does |
|---|---|
| `node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts target <url> [--allow-writes] [--run prod-<id>]` | pick the target; refuses unknown hosts and `--allow-writes` on production |
| `… vprod.ts doctor` | the checks above, `doctor.json` |
| `… vprod.ts probe <feature> <label> <METHOD> <path> [--json '<body>'] [--expect N] [--expect-code CODE]` | one HTTP request with evidence; refuses writes on read-only targets |
| `… vprod.ts guard` | prints the in-page guard for `javascript_tool` |
| `… vprod.ts record <feature> <label>` / `keep <feature> <label> <file>` | evidence |
| `… vprod.ts cleanup` | drop write permission, check and list evidence |

`vprod.ts` is its own harness rather than a wrapper of `verify-diabe-teach-web/scripts/vweb.ts`: `vweb.ts` exports nothing, hard-codes `http://localhost:5173` and its `.verification/CURRENT` run, and runs its CLI on import, so it cannot take a base URL without editing it. Its record/keep/redact approach is carried over. Lint: the repo's ESLint config ignores `.agents/`; check changes with `npx eslint --no-ignore .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts .agents/skills/verify-diabe-teach-prod/scripts/guard.js`.

## Keeping the map honest

Use `/maintain-verification-skill` when screens, routes or deploy settings change.
