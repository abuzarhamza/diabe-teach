# Spec: "Forgot your password?" screens (React web app)

**Status:** done (2026-12-23, `feat/password-reset`)

**Scope:** the React web app only (`web/`). The API is `../password-reset/spec.md`: `POST /api/v1/accounts/password-reset` (202 / 429 / 503) and `/password-reset/confirm` (200 / 400 / 404 / 503).

## Problem Statement

The Login screen has no way out for a teacher who forgot their password. After "Wrong email or password." they can only keep guessing until the account locks.

## Solution

1. The Login screen's sign-in form gets a **"Forgot your password?"** link to `/reset-password`. It carries the typed email, if there is one.
2. `/reset-password` has two steps on one screen:
   - **Step 1 (ask):** an **Email** field and **Email me a code**, with the Turnstile widget. On 202 it shows: "If an account uses this email, we sent it a code. It works for 5 days."
   - **Step 2 (set):** **Code**, **New password** and **Confirm new password** fields, **Set new password**, and **Send a new code**. On 200 the app stores the Account Token and opens Game Setup, as sign-in does.
3. A teacher who already has a code can go straight to step 2 with "I have a code".

## Decisions (defaults, change any)

- The Code field behaves like "Enter your code": `autocomplete="one-time-code"`, `autocapitalize="characters"`, and the same 8-character check before sending. Reuse `web/src/domain/sign-up-code.ts`.
- The password fields: `autocomplete="new-password"`; the same rules as Create account, checked before sending; the two fields must match.
- Sentences:
  - sent: "If an account uses this email, we sent it a code. It works for 5 days." (the same for any email);
  - wrong code: "That code is not right. N tries left.";
  - not found: "That code has ended (after 5 days or too many wrong tries). Ask for a new one.";
  - too soon: "Wait N seconds before asking again.";
  - email not sent: "We couldn't send the email. Try again in a few minutes.";
  - unavailable (503 `PASSWORD_RESET_UNAVAILABLE`): "Password reset isn't available on this site yet. Contact the site owner.";
  - done: no message; Game Setup opens.
- Turnstile guards the buttons that send an email (**Email me a code**, **Send a new code**), as on "Enter your code"; **Set new password** needs none (the code is the proof).
- `/reset-password` goes under the "private pages" route when `../crawler-agent-guidance/` is built.

## Testing

- Domain: the password-match check and the sentences.
- Screens with `renderApp` and the fake fetch:
  - the Login link carries the email;
  - 202 moves to step 2;
  - confirm 200 opens Game Setup with the token stored;
  - each refusal and each resend answer;
  - "I have a code".
- BDD on `dev:local`: forgot password, read the code from the outbox, set a new password, land in Game Setup, sign out, sign in with the new password.
- Chrome check on a deploy preview the owner names (dev database only). On production, read-only: the link and the step-1 screen render, and nothing is submitted.

## Out of Scope

- The API (`../password-reset/`).
- Changing the password while signed in.

## Tickets

- `issues/01-forgot-password-screens.md`
