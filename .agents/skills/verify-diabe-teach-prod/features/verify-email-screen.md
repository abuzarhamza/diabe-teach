# Enter your code

`/verify-email` ("Enter your code", ADR-0011) is where a new teacher types the 8-character code emailed after `Create account`. On a deployed site an agent checks the screen and its client-side refusals without sending anything. On a build without the flow, the route falls through to the catch-all and lands on `/login`: report **not deployed yet**.

## Sub-features

- `verify-deployed` doctor line `email-code flow … deployed`; `/verify-email` shows `h1` "Enter your code" and `form "Enter your code"`; otherwise **not deployed yet** (path ends `/login`).
- `verify-fields` Email (placeholder `name@school.org`, cursor here when opened directly), Code (placeholder `K7PM4RX9`, `autocomplete="one-time-code"`, hint "8 letters and numbers. Check your spam folder if it has not arrived."), buttons `Create my account`, `Send the code again`, link `Sign in` → `/login`. Intro when opened directly: "Type the email you signed up with and the 8-character code we emailed you. It works for 30 days."
- `verify-bad-email` `Create my account` or `Send the code again` with `not-an-email` → "Enter a valid email address, like name@school.org.", focus Email, nothing sent.
- `verify-code-shape` well-shaped email + a code containing `O` (`K7PM4ROX`, also with a dash `K7PM-4ROX`) → "Enter the 8 letters and numbers from the email. Codes never use 0, O, 1 or I.", focus Code, nothing sent.
- `verify-guarded` un-armed `Send the code again` with a well-shaped email is cancelled (`blockedActions`), no "We emailed the code again." toast.

## How to get to it (user POV)

- `Already have a code? Enter it` on `/login` (client-side navigation: the guard stays installed).
- Open `<target>/verify-email` directly.
- After `Create account` answers 202 (preview journey only; never on production).

## Driving it with Claude in Chrome + vprod

Preconditions: baseline; guard installed; `read_network_requests` cleared; doctor's flow line read.

- **Reach it.** Click the link on `/login`, or `navigate` to `/verify-email` and install the guard again. Read `({ path: location.pathname, h1: document.querySelector('h1')?.innerText, focused: document.activeElement?.id, labels: [...document.querySelectorAll('form[aria-label="Enter your code"] label')].map(l => l.innerText), codeAutocomplete: document.querySelector('#verify-code')?.getAttribute('autocomplete'), buttons: [...document.querySelectorAll('form[aria-label="Enter your code"] button')].map(b => b.innerText) })`. If `path` is `/login`, record it as not deployed yet and stop.
- **Bad email.** `find "Email textbox, Code textbox, Create my account button, Send the code again button"`. Click Email, type `not-an-email`. `__vprod.clientCheck("Send the code again")`, click it; read status. `__vprod.clientCheck("Create my account")`, click it; read status. Both: the email sentence, focus `verify-email`.
- **Code with O.** `triple_click` Email, type `vprod-check@example.test`; click Code, type `K7PM4ROX`. `__vprod.clientCheck("Create my account")`, click. Status is the code-shape sentence, focus `verify-code`.
- **Guarded resend.** Click `Send the code again` un-armed. `blockedActions` gains it; `.toast.ok` is absent.
- **Nothing sent.** `__vprod.report()`: `requests: []`, `blocked: []`, `noRequestLeft: true`; `read_network_requests` `/api/` empty. Record it all with `vprod record verify-email-screen client-refusals-no-network`; screenshot, look, `vprod keep`.
- **Backstop (optional).** `await fetch('/api/v1/accounts/sign-up', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(r => 'SENT ' + r.status, e => 'REJECTED: ' + e.message)` → `REJECTED: vprod guard blocked POST /api/v1/accounts/sign-up (read-only target)`. Even if the guard failed, an empty body is refused by the schema.

## Gotchas

- Clicking a button moves focus to it: read focus right after the refusal, before clicking anything else.
- `clientCheck` arms one action; a submit button consumes it on the submit event, `Send the code again` (type=button) on its click.
- Never put a valid-shaped code (8 chars from `A-HJ-NP-Z2-9`) with a well-shaped email and arm `Create my account` on production: that is a real verify request (the guard blocks it and the check fails).
- The screenshot tool greys out the Code field; rely on the recorded typed value.
- `88888888` is only the local `netlify dev` code. Deployed sites send real email.
