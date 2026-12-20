# Spec: "Enter your code" screen (React web app)

**Status:** done (built with PR #32, 2026-12-19)

**Scope:** the React web app only (`web/`). The API is `../sign-up-email-code/spec.md` (ADR-0011): `POST /api/v1/accounts/sign-up` (202), `/sign-up/verify` (201), `/sign-up/resend` (202 / 429).

## Problem Statement

The Login screen's **Create account** expects sign-up to answer 201 with an Account Token. The API now answers 202 and emails an 8-character code; the account exists only after the code is entered. The web app has nowhere to enter it.

## Solution

1. **Create account** on 202 opens `/verify-email`, carrying the email.
2. `/verify-email` ("Enter your code") has **Email** (prefilled when known) and **Code** fields, **Create my account**, and **Send the code again**. The right code stores the Account Token and opens Game Setup, as sign-in does.
3. The Login screen links "Already have a code? Enter it", so a teacher can come back within 30 days, on any device.

## Decisions (defaults, change any)

- The Email field stays on the screen (prefilled from Create account), so a reload, another device, or coming back days later still works.
- Code field: `autocomplete="one-time-code"`, `autocapitalize="characters"`, no spell check. The code is read in any case; spaces and dashes are ignored. Checked before sending: 8 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
- Sentences:
  - wrong code: "That code is not right. N tries left." (focus Code);
  - not found: "No sign-up is waiting for this email: it ended after 30 days or too many wrong codes. Create your account again.";
  - already registered: "That email is already registered. Sign in instead.";
  - re-sent: "We emailed the code again.";
  - too soon: "Wait N seconds before asking again." (minutes from 60 s);
  - email not sent (sign-up or resend): "We couldn't send the email. Try again in a few minutes."
- No countdown on the resend button: the server's 429 says how long to wait.
- `/verify-email` goes under the "private pages" route when `../crawler-agent-guidance/` is built.

## Testing

- Domain: code check and the sentences (`web/tests/domain/sign-up-code.test.ts`).
- Screens with `renderApp` and the fake fetch: Create account → `/verify-email` with the email; verify 201 → Game Setup with the token stored; each refusal; resend 202 / 429 / 404 / 503; the Login link.
