# Reset a forgotten password

A teacher who forgot their password clicks `Forgot your password?` under the sign-in form on `/login`. It opens "Reset your password" (`/reset-password`) with the email they had typed carried over. `Email me a code` asks the server to email an 8-character code (ADR-0012); the screen then always reads "If an account uses this email, we sent it a code. It works for 5 days.", whether or not an account uses that email, and moves to the second step: Code, New password, Confirm new password, `Set new password` and `Send a new code`. The right code with a valid new password changes the password, stores the Account Token and opens Game setup; the old password stops working and a "password was changed" email follows. Under netlify dev (every launch of this skill) the code is always `88888888` and both emails go to `.netlify/dev-outbox.jsonl`.

## Sub-features

- `reset-link`: `Forgot your password?` (`/reset-password`) carries the email typed in `Teacher sign in`; the page shows "Reset your password", "Type the email you sign in with. We'll email you an 8-character code.", `Email me a code`, `I have a code` and the link `Remembered it? Sign in`.
- `reset-code-sent`: `Email me a code` sends `POST /api/v1/accounts/password-reset -> 202` and shows "If an account uses this email, we sent it a code. It works for 5 days." with the step-2 fields (focus in Code). One "Your Concept Chain password reset code" email is in the outbox.
- `reset-have-a-code`: `I have a code` goes straight to step 2 without sending anything.
- `reset-code-wrong`: a well-shaped wrong code reads "That code is not right. N tries left." (`RESET_CODE_WRONG`); the 5th wrong code ends the reset (later codes get `RESET_NOT_FOUND`).
- `reset-mismatch`: different New password and Confirm new password read "The two new passwords don't match." before anything is sent.
- `reset-resend-quiet`: `Send a new code` within a minute shows the same "If an account uses this email…" sentence and sends **no** second email (the server answers 202 either way, so the screen never reveals which emails have accounts; there is no "Wait N seconds" here, unlike "Enter your code").
- `reset-right-code`: the right code (spaces or dashes allowed) with matching new passwords sends `POST …/password-reset/confirm -> 200`, stores `cc-account-token-v1` and opens `/setup`. The old password then gets "Wrong email or password." (`INVALID_CREDENTIALS`), the new one signs in, and "Your Concept Chain password was changed" is in the outbox.

## How to get to it (user POV)

- On `http://localhost:5173/login` (signed out), type an email in `Teacher sign in`, then click the link `Forgot your password?`.
- Or open `http://localhost:5173/reset-password` directly (Email empty).

## Driving it with Claude in Chrome

Preconditions: the baseline (signed out); an account made with `vapi` sign-up and verify (see [Create a teacher account](./create-account.md) or SKILL.md "Teacher account"), for example `reset-teacher@example.test` / `correct-horse-battery`.

- **`reset-link`.** `find` the Email field of form `Teacher sign in`, type the account's email, then click the link `Forgot your password?`. Poll until `location.pathname === '/reset-password'`; read the heading, the Email field's value and the button names with `javascript_tool`.
- **`reset-code-sent`.** Click `Email me a code`. Poll for the sentence "If an account uses this email, we sent it a code. It works for 5 days." and the labels Code, New password, Confirm new password. Check the outbox: `vapi outbox reset-password code-sent <email> --expect-count 2` (the sign-up code plus this one).
- **`reset-code-wrong`.** Type `AAAAAAAA` in Code and the same new password (at least 10 characters) in both password fields, click `Set new password`; read the `role="status"` text: "That code is not right. 4 tries left." and `RESET_CODE_WRONG`.
- **`reset-mismatch`.** Change Confirm new password to something else and click `Set new password`: "The two new passwords don't match.", and the console shows no new `POST …/confirm`.
- **`reset-resend-quiet`.** Click `Send a new code` within a minute of the first: the same "If an account uses this email…" sentence; `vapi outbox … --expect-count 2` still holds (no second reset email).
- **`reset-right-code`.** Type `8888 8888` in Code and matching new passwords, click `Set new password`, poll for `/setup`. Then `Sign out`, sign in with the old password (expect "Wrong email or password." `INVALID_CREDENTIALS`), then the new one (expect `/setup`). The outbox holds "Your Concept Chain password was changed" for the email.
- **Proof.** `vweb record reset-password <label>` the route, the visible sentence and the account-token presence after each step; keep a screenshot of step 2 and of `/setup`. End with `Sign out`.

## Gotchas

- Use a fresh account per run: the code lasts 5 days, so a second run on the same email in the same database renews the earlier reset.
- The step-1 sentence is identical for an unknown email: proving a send needs the outbox, not the screen.
- `Send a new code` within 60 s (or a sixth send in an hour) is silently not sent. Wait a minute before expecting a second email.
- `Email me a code` and `Send a new code` carry the Turnstile token only when the build has `VITE_TURNSTILE_SITE_KEY`; local runs have none, so no widget shows and the server skips the check. `Set new password` never needs one.
