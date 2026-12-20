# Create a teacher account

A teacher without an account types an email and a password on `/login` and clicks `Create account`. A malformed email or a short password is refused before anything is sent. An email already registered (in any letter case, with surrounding spaces) is refused by the server. Otherwise the server emails an 8-character code (ADR-0011) and the browser opens "Enter your code" (`/verify-email`) with the email filled in and the cursor in Code. The right code creates the account, stores the Account Token and lands on Game setup. Under netlify dev (every launch of this skill) the code is always `88888888` (`DEV_ONLY_SIGN_UP_CODE`), and the email is appended to `.netlify/dev-outbox.jsonl`, never sent. A teacher who left the screen comes back through `Already have a code? Enter it` on `/login`. With `SIGN_UP_EMAIL_VERIFICATION=off` on the server, `Create account` creates the account at once (`POST …/sign-up -> 201`) and goes straight to `/setup`; `launch.sh` never sets it, so the recipe below assumes verification on.

## Sub-features

- `sign-up-bad-email`: an email not shaped like `name@school.org` is refused locally.
- `sign-up-short-password`: a password under 10 characters is refused locally.
- `sign-up-code-sent`: `Create account` sends `POST /api/v1/accounts/sign-up -> 202` and opens `/verify-email`: heading "Enter your code", "We emailed an 8-character code to <email as typed>. It works for 30 days.", Email prefilled, focus in Code. No Account Token yet. One email to the normalised address is in the dev outbox.
- `code-shape-local`: a code that is not 8 of `A–H J–N P–Z 2–9` (after removing spaces and dashes, any case) is refused locally with "Enter the 8 letters and numbers from the email. Codes never use 0, O, 1 or I.", focus in Code.
- `code-wrong`: a well-shaped wrong code reads "That code is not right. N tries left." (`SIGN_UP_CODE_WRONG`), focus in Code. The 5th wrong code ends the sign-up.
- `resend-too-soon`: `Send the code again` within 60 s of the last email reads "Wait N seconds before asking again." (`RESEND_TOO_SOON`); after a minute it reads "We emailed the code again." and a second email is in the outbox.
- `sign-up-ended`: a code for an email with no waiting sign-up (never started, used up, or ended by wrong codes) reads "No sign-up is waiting for this email: it ended after 30 days or too many wrong codes. Create your account again." (`SIGN_UP_NOT_FOUND`), focus in Email, with the link `Back to Create account` (`/login`).
- `code-right`: the right code, typed with spaces or dashes in any case, sends `POST …/sign-up/verify -> 201`, stores `cc-account-token-v1` and opens `/setup` signed in.
- `have-a-code-link`: `Already have a code? Enter it` under the sign-in form opens `/verify-email` with an empty Email (focus there) and the intro "Type the email you signed up with and the 8-character code we emailed you. It works for 30 days."
- `sign-up-taken`: an email already registered is refused by the server, and the cursor goes to Email.

## How to get to it (user POV)

- Open `http://localhost:5173/login`, fill in Email and Password in form `Teacher sign in`, and click `Create account` (not `Sign in`).
- Form `Enter your code` on `/verify-email`: Email (`#verify-email`), Code (`#verify-code`, `autocomplete="one-time-code"`, placeholder "K7PM4RX9"), buttons `Create my account` and `Send the code again`; under it "Already have an account? Sign in".
- `Already have a code? Enter it` on `/login`, or `navigate` to `/verify-email` directly (same empty form).

## Driving it with Claude in Chrome

Preconditions:

- Baseline from [README](./README.md). `/login` shows the form.
- No account or waiting sign-up exists for `code.teacher@example.test` or `gs-teacher@example.test`, and none ever for `nobody@example.test`. Any new launch meets this.

Steps:

- **`sign-up-bad-email`.** Type `not-an-email` and `correct horse battery`, then click `Create account`. The status in `form[aria-label="Teacher sign in"]` reads "Enter a valid email address, like name@school.org." and focus is on Email. No `POST /api/v1/accounts/sign-up` appears in the console.
- **`sign-up-short-password`.** Type `code.teacher@example.test` and `short`, then click `Create account`. The status reads "Password too short: use at least 10 characters." and focus is on Password. No sign-up request is sent.
- **`sign-up-code-sent`.** Type `Code.Teacher@Example.test` and `correct horse battery`, click `Create account`, and poll until `location.pathname` is `/verify-email`. Read: `h1` "Enter your code", `.brand p` "We emailed an 8-character code to Code.Teacher@Example.test. It works for 30 days." (as typed, trimmed), `#verify-email` value `Code.Teacher@Example.test`, `document.activeElement.id` `verify-code`, the two buttons, `cc-account-token-v1` absent. Console: `POST /api/v1/accounts/sign-up -> 202`. Side effect: `vapi outbox create-account sign-up-email code.teacher@example.test --expect-count 1 --expect-sign-up-code 88888888` (never `cat` the outbox). Screenshot.
- **`code-shape-local`.** `find` the Code textbox and `Create my account`. Type `O1O1O1O1`, click `Create my account`: the status in `form[aria-label="Enter your code"]` reads the code-shape sentence, focus stays in Code, no API call.
- **`code-wrong`.** Replace the code with `AAAAAAAA` and click `Create my account`: "That code is not right. 4 tries left." followed by `SIGN_UP_CODE_WRONG`, focus in Code; console `POST /api/v1/accounts/sign-up/verify -> 400`. Screenshot.
- **`resend-too-soon`.** Click `Send the code again` within a minute of `Create account`: "Wait N seconds before asking again." followed by `RESEND_TOO_SOON` (N counts down from 60; 22 in the proving run, 39 s after sign-up); console `POST …/sign-up/resend -> 429`. Wait out N (a shell `sleep`), click again: a second status reads "We emailed the code again."; console `POST …/sign-up/resend -> 202`; `vapi outbox create-account resend-email code.teacher@example.test --expect-count 2 --expect-sign-up-code 88888888`.
- **`code-right`.** Replace the code with `8888-8888` (the dash is stripped; letters would be upper-cased, but the local code is all digits) and click `Create my account`. Poll until the path is `/setup` and `[role=radiogroup] input` exists. The TopBar reads "Packs Signed in as code.teacher@example.test Sign out" (the normalised email), `cc-account-token-v1` is present (report its length only). Console: `POST /api/v1/accounts/sign-up/verify -> 201`, `GET /api/v1/accounts/me -> 200`, `GET /api/v1/packs -> 200`. Screenshot.
- **Second view.** Run `vapi req create-account sign-in-check POST /api/v1/accounts/sign-in --json '{"email":"code.teacher@example.test","password":"correct horse battery"}' --expect 200 --expect-field email=code.teacher@example.test`. The account exists server-side with the password typed at `Create account`.
- **`sign-up-taken`.** Choose `Sign out`, then on `/login` type ` CODE.teacher@example.TEST ` (other case, surrounding spaces) and `correct horse battery`, then click `Create account`. The status reads "That email is already registered. Sign in instead." followed by `EMAIL_ALREADY_REGISTERED`, focus is on Email, the path stays `/login`; console `POST …/sign-up -> 409`.
- **`have-a-code-link`.** Start a waiting sign-up with `vapi req create-account setup-sign-up POST /api/v1/accounts/sign-up --json '{"email":"gs-teacher@example.test","password":"correct horse battery"}' --expect 202`. On `/login` click `Already have a code? Enter it`: path `/verify-email`, Email empty and focused, the "Type the email you signed up with…" intro.
- **`sign-up-ended`.** Type `nobody@example.test`, then Code `8888 8888`, and click `Create my account`: the ended sentence followed by `SIGN_UP_NOT_FOUND`, focus in Email, link `Back to Create account` → `/login`; console `POST …/sign-up/verify -> 404`. Screenshot.
- **`code-right` from the link.** Replace the Email with `gs-teacher@example.test` (the code `8888 8888` stays) and click `Create my account`: `/setup`, "Signed in as gs-teacher@example.test". This teacher can go on into [Game Setup](./game-setup.md) (`setup-start`).
- **Proof.** `vweb record` each status, focus and path, `vweb keep` the screenshots of "Enter your code" on arrival, the wrong-code refusal, the ended sign-up and `/setup` after the code. End signed out.

## Gotchas

- Both `/login` buttons submit the same form. Enter in a field means `Sign in`, not `Create account`. On "Enter your code", Enter means `Create my account`.
- The password field keeps `autocomplete="current-password"`, so Chrome may offer a saved password. Clear the field before typing.
- The Code field shows as a grey block in Claude in Chrome screenshots once it holds text (seen in every screenshot of run `maintain-web-2026-12-19-su`). Read its length with `javascript_tool` instead of trusting the picture; never return the code value of a real (non-dev) email.
- The dev outbox file outlives launches and holds email bodies. Use `vapi outbox` (counts only this launch's lines); don't `cat` it.
- The re-send window is one email a minute and five an hour per sign-up. A `Create account` again for the same email answers 202 and only re-sends when that limit allows.
- Each wrong code burns one of five tries for that email, and the 5th ends the sign-up. Use a fresh email per run, or relaunch.
- The web email check copies the server's rule. If the two drift, a value may pass locally and then get a `400 INVALID_REQUEST_BODY` from the server (shown with the same field sentence). Record which one refused it from the console.
- Accounts live until cleanup. Use a fresh email for each run of `code-right`.
