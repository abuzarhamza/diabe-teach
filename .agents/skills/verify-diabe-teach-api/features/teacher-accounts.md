# Teacher accounts

A teacher signs up with an email and a password, receives an 8-character code by email, and confirms it to create the Instructor Account and get an Account Token (ADR-0011). Later they sign in again to get a new Account Token and read their own profile. The API limits code re-sends, ends a sign-up after five wrong codes, refuses wrong credentials without revealing which part was wrong, locks the account after repeated wrong passwords, and refuses a session Capability Token where an Account Token is required.

## Sub-features

- `account-sign-up` stores a Pending Sign-up, normalises the email (trimmed, lower-cased), emails the code and answers `202 { status: "code-sent", resendAfterSec }` with no account and no token yet.
- `account-sign-up-email` writes one email with the code to the dev outbox (`.netlify/dev-outbox.jsonl`) instead of sending it. Under netlify dev the code is always `88888888`.
- `account-sign-up-resend` re-sends the same code, and refuses a re-send within 60 s with `429 RESEND_TOO_SOON`.
- `account-sign-up-verify` turns the Pending Sign-up into the account on the right code and answers `201 { accountId, email, accountToken, expiresAt }`; the Pending Sign-up is then gone.
- `account-sign-up-wrong-code` refuses a wrong code with `400 SIGN_UP_CODE_WRONG` and `details.triesLeft`; the 5th wrong code ends the Pending Sign-up (`404 SIGN_UP_NOT_FOUND`).
- `account-sign-up-not-found` answers `404 SIGN_UP_NOT_FOUND` to verify or resend for an email with no Pending Sign-up.
- `account-sign-up-duplicate` refuses a sign-up for an email that already has an account.
- `account-sign-up-invalid` refuses a password shorter than 10 characters.
- `account-sign-in` returns a new Account Token for the same account.
- `account-sign-in-refused` gives the same `INVALID_CREDENTIALS` answer for a wrong password and for an unknown email.
- `account-lockout` locks the account for 15 minutes on the 5th wrong password in a row.
- `account-me` returns the profile behind an Account Token.
- `account-me-token-kind` refuses a missing token and a session Capability Token on `/accounts/me`.
- `account-api-key` refuses an `/api/v1` call that has no `x-api-key`.

## How to get to it (user POV)

- `POST /api/v1/accounts/sign-up` with `{ "email", "password" }` (no bearer token): `202` with verification on (what the local launch runs; deployed sites default to off), `201` with the account and token when the server runs with `SIGN_UP_EMAIL_VERIFICATION=off` (then verify and resend answer `404 SIGN_UP_NOT_FOUND`).
- `POST /api/v1/accounts/sign-up/verify` with `{ "email", "code" }` (no bearer token).
- `POST /api/v1/accounts/sign-up/resend` with `{ "email" }` (no bearer token).
- `POST /api/v1/accounts/sign-in` with `{ "email", "password" }` (no bearer token).
- `GET /api/v1/accounts/me` with `Authorization: Bearer <Account Token>`.
- The code arrives by email. Under netlify dev the email is appended to `.netlify/dev-outbox.jsonl` and never sent; `vapi outbox` reads it for one recipient.
- Bruno: `docs/api/bruno/02-Instructor-Accounts/` (`vapi bruno teacher-accounts 02-Instructor-Accounts`), happy path only.

## Driving it with vapi

Preconditions:

- Baseline from the [README](./README.md), and `vapi doctor` printed `DOCTOR HEALTHY`.
- The server was launched by `launch.sh` (netlify dev, so the fixed code `88888888` and the outbox are in effect, and `dev:local` sets `SIGN_UP_EMAIL_VERIFICATION=on`).
- No account or Pending Sign-up exists yet for `verify.teacher@example.edu`, `tries.teacher@example.edu` or `lock.teacher@example.edu`. Any new launch meets this.

- **Sign up (mixed-case email with spaces).** Run `vapi req teacher-accounts sign-up POST /api/v1/accounts/sign-up --json '{"email":"  Verify.Teacher@Example.edu ","password":"correct horse battery"}' --expect 202 --expect-field status=code-sent --expect-field resendAfterSec=60`. No account and no token exist yet.
- **The code email (side effect).** Run `vapi outbox teacher-accounts sign-up-email verify.teacher@example.edu --expect-count 1 --expect-sign-up-code 88888888`. The evidence shows one email since launch to the normalised address, its subject and the code; it never copies the body.
- **Resend too soon.** Run `vapi req teacher-accounts resend-too-soon POST /api/v1/accounts/sign-up/resend --json '{"email":"verify.teacher@example.edu"}' --expect 429 --expect-code RESEND_TOO_SOON`. `details.retryAfterSec` is at most 60. Nothing is sent: `vapi outbox teacher-accounts resend-not-sent verify.teacher@example.edu --expect-count 1`.
- **Wrong code.** Run `vapi req teacher-accounts verify-wrong-code POST /api/v1/accounts/sign-up/verify --json '{"email":"verify.teacher@example.edu","code":"AAAAAAAA"}' --expect 400 --expect-code SIGN_UP_CODE_WRONG --expect-field details.triesLeft=4`.
- **Verify.** Run `vapi req teacher-accounts verify POST /api/v1/accounts/sign-up/verify --json '{"email":"  Verify.Teacher@Example.edu ","code":"88888888"}' --expect 201 --expect-field email=verify.teacher@example.edu --save accountToken=accountToken --save accountId=accountId`. The response is `201` with `{ accountId, email: "verify.teacher@example.edu", accountToken, expiresAt }`, and `expiresAt` is about 12 h later.
- **Code used up.** Run `vapi req teacher-accounts verify-again POST /api/v1/accounts/sign-up/verify --json '{"email":"verify.teacher@example.edu","code":"88888888"}' --expect 404 --expect-code SIGN_UP_NOT_FOUND`. The Pending Sign-up was deleted when the account was created.
- **Verify or resend for an unknown email.** Run `vapi req teacher-accounts verify-unknown POST /api/v1/accounts/sign-up/verify --json '{"email":"nobody@example.edu","code":"88888888"}' --expect 404 --expect-code SIGN_UP_NOT_FOUND` and `vapi req teacher-accounts resend-unknown POST /api/v1/accounts/sign-up/resend --json '{"email":"nobody@example.edu"}' --expect 404 --expect-code SIGN_UP_NOT_FOUND`.
- **Duplicate sign-up.** Run `vapi req teacher-accounts sign-up-duplicate POST /api/v1/accounts/sign-up --json '{"email":"verify.teacher@example.edu","password":"another long password"}' --expect 409 --expect-code EMAIL_ALREADY_REGISTERED`. This proves the account was stored under the normalised email. No email is sent: `vapi outbox teacher-accounts duplicate-not-sent verify.teacher@example.edu --expect-count 1`.
- **Short password.** Run `vapi req teacher-accounts sign-up-short-password POST /api/v1/accounts/sign-up --json '{"email":"short.pw@example.edu","password":"short"}' --expect 400 --expect-code INVALID_REQUEST_BODY --expect-field details.field=password`.
- **Sign in.** Run `vapi req teacher-accounts sign-in POST /api/v1/accounts/sign-in --json '{"email":"verify.teacher@example.edu","password":"correct horse battery"}' --expect 200 --expect-field accountId={{accountId}} --save signInToken=accountToken`. The response is `200` for the same `accountId`, so the password chosen at sign-up carried over to the account.
- **Read profile with the sign-in token.** Run `vapi req teacher-accounts me GET /api/v1/accounts/me --auth signInToken --expect 200 --expect-field accountId={{accountId}} --expect-field email=verify.teacher@example.edu`. The response is `{ accountId, email, createdAt }`. This second view proves the account persisted.
- **Wrong password.** Run `vapi req teacher-accounts sign-in-wrong-password POST /api/v1/accounts/sign-in --json '{"email":"verify.teacher@example.edu","password":"not my password"}' --expect 401 --expect-code INVALID_CREDENTIALS`.
- **Unknown email.** Run `vapi req teacher-accounts sign-in-unknown-email POST /api/v1/accounts/sign-in --json '{"email":"nobody@example.edu","password":"correct horse battery"}' --expect 401 --expect-code INVALID_CREDENTIALS`. The `message` is identical to the wrong-password one, so an attacker cannot tell which emails have accounts.
- **Profile without a token.** Run `vapi req teacher-accounts me-no-token GET /api/v1/accounts/me --expect 401 --expect-code UNAUTHORIZED_TOKEN`.
- **Profile with a Capability Token.** Create a solo session to get a session token, then present it to `/me`. Run `vapi req teacher-accounts solo-session POST /api/v1/sessions --json '{"packId":"diabe-teach","mode":"solo","adjudicationMode":"peer-instructor"}' --expect 201 --save soloInstructorToken=instructorToken`, then `vapi req teacher-accounts me-capability-token GET /api/v1/accounts/me --auth soloInstructorToken --expect 401 --expect-code UNAUTHORIZED_TOKEN`.
- **Missing API key.** Run `vapi req teacher-accounts sign-in-no-api-key POST /api/v1/accounts/sign-in --no-key --json '{"email":"verify.teacher@example.edu","password":"correct horse battery"}' --expect 401 --expect-code UNAUTHORIZED_TOKEN`.
- **Five wrong codes end the sign-up.** Run `vapi req teacher-accounts tries-sign-up POST /api/v1/accounts/sign-up --json '{"email":"tries.teacher@example.edu","password":"correct horse battery"}' --expect 202`. Then run `vapi req teacher-accounts tries-wrong-code POST /api/v1/accounts/sign-up/verify --json '{"email":"tries.teacher@example.edu","code":"AAAAAAAA"}'` five times. Attempts 1 to 4 return `400 SIGN_UP_CODE_WRONG` with `details.triesLeft` 4, 3, 2, 1, and attempt 5 returns `404 SIGN_UP_NOT_FOUND`. Then `vapi req teacher-accounts tries-right-code POST /api/v1/accounts/sign-up/verify --json '{"email":"tries.teacher@example.edu","code":"88888888"}' --expect 404 --expect-code SIGN_UP_NOT_FOUND`: even the right code is refused, because the Pending Sign-up is gone.
- **Lockout.** Sign up and verify a second teacher: `vapi req teacher-accounts lock-sign-up POST /api/v1/accounts/sign-up --json '{"email":"lock.teacher@example.edu","password":"correct horse battery"}' --expect 202`, then `vapi req teacher-accounts lock-verify POST /api/v1/accounts/sign-up/verify --json '{"email":"lock.teacher@example.edu","code":"88888888"}' --expect 201`. Then run `vapi req teacher-accounts lock-wrong-password POST /api/v1/accounts/sign-in --json '{"email":"lock.teacher@example.edu","password":"wrong password"}'` five times. Attempts 1 to 4 return `401 INVALID_CREDENTIALS`, and attempt 5 already returns `423 ACCOUNT_TEMPORARILY_LOCKED` with `details.lockedUntil` about 15 minutes ahead. Then run `vapi req teacher-accounts lock-correct-password POST /api/v1/accounts/sign-in --json '{"email":"lock.teacher@example.edu","password":"correct horse battery"}' --expect 423 --expect-code ACCOUNT_TEMPORARILY_LOCKED`: even the correct password is refused, with the same `lockedUntil`.
- **Proof.** `.verification/<run-id>/teacher-accounts/` holds one `PASS` file per command, in order (35 files: `01-sign-up` … `35-lock-correct-password`; the unchecked repeated `tries-wrong-code` and `lock-wrong-password` calls show their status in the file). The `verify`, `sign-in` and `me` files show the same `accountId`, the `outbox` files show the email side effect, and `dev-local.log` has a pino line for each request. Proved end to end at `6a93e4e` (run `proof-sign-up-email-code`).

## Gotchas

- Sign-up no longer returns a token. Any recipe that needs a teacher must sign up (`--expect 202`) and then verify with code `88888888` (`--expect 201 --save accountToken=accountToken`). The fixed code exists only under netlify dev (`DEV_ONLY_SIGN_UP_CODE` in `src/app-runtime.ts`); a deployed site generates a random code and sends real email.
- With `SIGN_UP_EMAIL_VERIFICATION=off` sign-up answers `201` with the token directly and verify and resend answer `404`. `dev:local` (which `launch.sh` runs) sets it to on, so the recipes above assume it is on.
- `.netlify/dev-outbox.jsonl` survives relaunches and is never cleaned. `vapi outbox` counts only lines written since this run's `dev-local.pid` was created, so counts start at 0 on each launch. The file holds recipients and bodies; don't `cat` it into a transcript, use `vapi outbox`.
- Re-signing up for an email with a Pending Sign-up answers `202` again (same code, new password) and only re-sends when the one-a-minute / five-an-hour limit allows.
- The email is normalised only on the way in. Assert the `email` the server returns, not the string you sent.
- The Bruno sign-up request uses a fixed email and accepts `201` or `409`, so it proves nothing on its second run. Use the `vapi` bullets above.
- The lockout bullets leave `lock.teacher@example.edu` locked for 15 minutes, and the wrong-code bullets end `tries.teacher@example.edu`'s sign-up. Use fresh emails (or relaunch) when you repeat them on the same instance.
- Sign-up, verify and sign-in take a few hundred ms each, because Argon2id hashing is deliberately slow. Don't treat that as a hang.
- A `solo` session needs no Account Token. Creating a `classroom` session without one returns `401 UNAUTHORIZED_TOKEN`, which [session-lifecycle](./session-lifecycle.md) covers.
