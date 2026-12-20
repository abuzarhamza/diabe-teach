# diabe-teach deployed-site verification map

The maintained source for checking the deployed diabe-teach site (production or a deploy preview). Target, doctor, guard, evidence and cleanup are in [`../SKILL.md`](../SKILL.md). Read its Rules first.

`vprod …` below means `node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts …` (or define `vprod() { node --import tsx .agents/skills/verify-diabe-teach-prod/scripts/vprod.ts "$@"; }` in every Bash call). It is not on PATH.

## Baseline preconditions

- `vprod target <url>` printed the target you meant, `READ-ONLY` unless the human named a preview and confirmed it uses the dev database.
- `vprod doctor` printed `DOCTOR HEALTHY` for this target in this run. Note its `email-code flow` line: features adapt to it.
- Claude in Chrome is connected; you work in a tab you created.
- After every `navigate`: paste `vprod guard`'s output into `javascript_tool` before any click, then `read_network_requests` with `clear: true`.
- The tab starts signed out: `/login` shows `form "Teacher sign in"`, not "Signed in as". On production you never sign in, so a signed-in panel there means a human's session in this Chrome profile: stop and tell the user rather than click `Sign out`.

## Driving conventions

- Find by role and accessible name (`form "Teacher sign in"`, `button "Create my account"`), never coordinates.
- Navigate by route path. Wait by polling `location.pathname` or the element you expect.
- On a read-only target, a guarded button is clicked only after `__vprod.clientCheck("<name>")` and only with input the app refuses on its own.
- Record each check with `vprod record <feature> <label>`; screenshots with `vprod keep` after looking at them.

## Proof and skip reporting

- A client-side check is proven only by the visible refusal AND `__vprod.report()` with `requests: []`, `noRequestLeft: true`, AND `read_network_requests` `/api/` empty.
- If the doctor says `email-code flow: not deployed yet`, report verify-email-screen as **not deployed yet** (with the redirect you saw), not as failed and not as passed.
- A blocked request in `blocked` during a client-side check is a FAIL of that check: the input reached the network layer.
- Never report the preview journey as done on production, and never run it without `--allow-writes` given by the human's confirmation.

## Feature entry contract

Each file: H1 and one paragraph, then `Sub-features`, `How to get to it (user POV)`, `Driving it with Claude in Chrome + vprod`, `Gotchas`.

## Features

- [Login screen](./login-screen.md): the three forms, their labels and buttons, the guard cancelling write buttons, the empty sign-in refusal. Read-only.
- [Enter your code](./verify-email-screen.md): `/verify-email` fields and buttons, client-side refusals with no request sent; or "not deployed yet". Read-only.
- [Routing guards](./routing-guards.md): `/setup` signed out → `/login` "Sign in to continue.", unknown route → `/login`, `/api/nope` JSON 404. Read-only.
- [API health and headers](./api-health-and-headers.md): `/api/health`, HSTS, bundle without `x-api-key`, empty-body sign-up probes. Read-only.
- [Preview account journey](./preview-account-journey.md): create account → Enter your code → Game Setup, sign in, start game, Solo Practice. Writes: preview only.
