# Preview account journey (writes; preview only)

The full teacher path on a deploy preview: create an account, confirm the emailed code on Enter your code, land on Game Setup, sign out and in, start a Classroom Game, and play one Solo Practice game. It writes accounts and games, so it runs ONLY on a `deploy-preview-<n>--conceptchainedu.netlify.app` that the human named in the request and confirmed uses the dev database. Never on production: there the owner follows the Human checklist in SKILL.md.

## Sub-features

- `journey-create` `Create account` with a new `vprod-<run>@example.test`-style address the human can receive mail for (or one they give you) → `/verify-email` "We emailed an 8-character code to <email>", cursor in Code.
- `journey-code` the code from the human → `Create my account` → `/setup`.
- `journey-signin` `Sign out` then `Sign in` → `/setup`.
- `journey-game` `Start game` on `/setup` → Lobby "Your game is open" with `.room .code`; `End game`.
- `journey-solo` `Start Solo Practice` → `/sessions/<id>` trial round.
- `journey-flag-off` with `SIGN_UP_EMAIL_VERIFICATION=off` on the preview, `Create account` goes straight to `/setup` (201).

## How to get to it (user POV)

- `/login` on the preview.

## Driving it with Claude in Chrome + vprod

Preconditions: the human's message names the preview and confirms it uses the dev database; `vprod target https://deploy-preview-<n>--conceptchainedu.netlify.app --allow-writes` printed `WRITES ALLOWED`; `vprod doctor` healthy; the guard prints `writes-allowed (preview)`.

- **Create.** Type the email and a 10+ character password into `Teacher sign in`, click `Create account`; poll for `/verify-email` (or `/setup` when the flag is off).
- **Code.** Ask the human for the code (their inbox, or Resend → Emails). Type it into Code, click `Create my account`, poll for `/setup`. Do not guess codes: 5 wrong tries end the sign-up.
- **Sign in, game, solo.** Follow `verify-diabe-teach-web` features `signed-in-panel-and-sign-out`, `teacher-sign-in`, `game-setup`, `solo-practice` with the preview's URL in place of `http://localhost:5173`.
- **Evidence.** Record each step; never record the Account Token (`acct: 'present'` only).
- **Cleanup.** `Sign out`; `vprod cleanup` (drops `allowWrites`).

## Gotchas

- `88888888` does not work on a preview: it uses Resend for real. The agent cannot read the mailbox; the human supplies the code or sets `SIGN_UP_EMAIL_VERIFICATION=off` for that preview.
- `--allow-writes` is refused on production by the helper, and the guard ignores it there too. If the human did not confirm the dev database, the journey is not run: report it as not run, with the reason.
- Not proven yet: no preview journey has been run with this skill (first run 2026-12-19 was read-only by instruction).
