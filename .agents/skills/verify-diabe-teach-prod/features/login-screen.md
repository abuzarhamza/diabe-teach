# Login screen

`/login` is the public front door: teachers sign in or create an account, learners join a class game with a room code, and anyone can start Solo Practice. On a deployed site an agent checks that all three forms render with the right labels, and that the write buttons are guarded.

## Sub-features

- `login-forms` shows `form "Teacher sign in"` (Email placeholder `name@school.org`, Password, `Sign in`, `Create account`), `form "Join a game"` (Room code placeholder `e.g. K7Q2MX`, Your name placeholder `Shown to your class`, `Join`) and `form "Solo Practice"` (Your name placeholder `Optional`, `Start Solo Practice`), under the brand lines "Teacher login", "Join your class game", "Solo Practice".
- `login-code-link` shows the link `Already have a code? Enter it` → `/verify-email` inside Teacher sign in, only when the email-code flow is deployed.
- `login-guarded` the guard cancels an un-armed `Sign in` click on a read-only target.
- `login-empty-refusal` an armed `Sign in` with empty fields shows "Enter your email and password." in the form's `role="status"`, focus in Email, and sends nothing.

## How to get to it (user POV)

- Open `<target>/login` (or `/`, or any unknown route, which redirects here).

## Driving it with Claude in Chrome + vprod

Preconditions: baseline; guard installed on `/login`; `read_network_requests` cleared.

- **Forms.** Run in `javascript_tool`: `({ path: location.pathname, bundle: [...document.scripts].map(s => s.getAttribute('src')).filter(Boolean), signedInPanel: /Signed in as/.test(document.body.innerText), forms: [...document.querySelectorAll('form')].map(f => ({ name: f.getAttribute('aria-label'), labels: [...f.querySelectorAll('label')].map(l => l.innerText), placeholders: [...f.querySelectorAll('input')].map(i => i.placeholder || null), buttons: [...f.querySelectorAll('button')].map(b => b.innerText), links: [...f.querySelectorAll('a')].map(a => a.innerText + ' -> ' + a.getAttribute('href')) })) })`. Expect the three forms above; `links` of Teacher sign in is `["Already have a code? Enter it -> /verify-email"]` when the doctor says the flow is deployed, `[]` otherwise. `vprod record login-screen three-forms`.
- **Guard.** `find "Sign in button"`, `computer left_click` its ref with empty fields. `__vprod.report().blockedActions` lists `{ name: "Sign in", event: "click" }`; no status text appears.
- **Empty refusal.** `__vprod.clientCheck("Sign in")`, click `Sign in` again. Status "Enter your email and password.", `document.activeElement.id` `email`, `report().requests` `[]`, `noRequestLeft: true`, `read_network_requests` `/api/` empty. Screenshot, look, `vprod keep login-screen client-check-sign-in <file>`; record the report.

## Gotchas

- Never type an email and password and arm `Sign in` on production: a well-shaped pair is sent (the guard would block it, and the check fails), and a real password must never be typed by an agent.
- The `Join` and `Start Solo Practice` buttons write (a seat, a Solo game). Do not arm them on production: their client-side checks are thin, so the request would reach the guard. Checking they render is enough.
- `document.scripts` also lists Netlify's own script (`/.netlify/scripts/hud` on production, `/.netlify/scripts/cdp` on previews, which adds a "Collaborate on this Deploy Preview" bar at the bottom).
- Production redeploys on every merge to `main`: compare the bundle name with `doctor.json` before comparing screens.
