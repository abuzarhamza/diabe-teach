# 01: Sign up with an emailed code, then verify

**What to build:** `POST /api/v1/accounts/sign-up` stores a Pending Sign-up and emails an 8-character code instead of creating the Instructor Account; `POST /api/v1/accounts/sign-up/verify` with the right code creates the Instructor Account and returns the Account Token (today's sign-up response); a wrong code answers 400 `SIGN_UP_CODE_WRONG`. Works the same on MongoDB and PostgreSQL. Under `netlify dev` the code lands in the local outbox. An email that already has an account answers 409 with no email sent.

**Blocked by:** transactional-email 01 (`EmailSenderPort` and its adapters)

**Status:** done (not deployed: see the release note)

**Spec:** `../spec.md` · **Contract:** drafted in commit `e4fc66e` (branch `docs/sign-up-email-code-openapi`); bring it in with this ticket.

**Release note:** do not deploy before the web "Enter your code" screen exists (separate web spec): the live app expects sign-up to sign the teacher in.

- [x] Domain: Pending Sign-up aggregate (start, verify right/wrong, tries left) with an 8-character code from a secure random port (fixed in tests); glossary entry; ADR "Instructor Accounts are created only after an emailed code".
- [x] Code stored as HMAC-SHA-256 with `SIGN_UP_CODE_SECRET` plus an AES-256-GCM ciphertext (needed by resend, ticket 03); constant-time compare.
- [x] `PendingSignUpRepositoryPort` with in-memory, MongoDB (`pending_sign_ups` collection, unique email, TTL index on `expires_at`) and PostgreSQL (one Drizzle migration with the full `pending_sign_ups` table, plain columns, `expires_at` index) adapters; `AppRuntime` wiring by `DATABASE_PROVIDER`; `pending-sign-up-repository.contract.test.ts` on all three (and the opt-in real Postgres run).
- [x] Use cases `StartSignUp` and `VerifySignUp`; the sign-up route answers 202 `{ status: "code-sent", resendAfterSec }`; the new verify route answers 201 / 400 / 404 / 409.
- [x] Contract from `e4fc66e`, regenerated request schemas, Bruno docs, MCP tools and the contract/drift tests all agree.
- [x] Handler tests with the fake email sender; nothing sensitive logged (`"sign-up code sent"` with message id only).
- [x] BDD `teacher-account-journey.feature` signs up, reads the code from `.netlify/dev-outbox.jsonl`, verifies, signs in; other features that create teachers go through it; passes on `dev:local` and `dev:local:postgres`.

## Comments

**2026-12-19:** Built on `feat/sign-up-email-code`. Domain `PendingSignUp` + `SignUpCode` (`src/domain/pending-sign-up/`), ADR-0011, glossary entry. `SignUpCodeSourcePort` (`CryptoSignUpCodeSource`; `FixedSignUpCodeSource` = `48210937` in tests) and `SignUpCodeCipherPort` (`HmacAesSignUpCodeCipher`: HMAC-SHA-256 keyed with the secret, constant-time compare; AES-256-GCM under an HKDF key, `reveal` ready for ticket 03). Full `pending_sign_ups` shape in both stores now (migration `20261219065919_pending_sign_ups`; Mongo unique `email` + TTL on `expiresAt`), so tickets 02-05 need no migration. Deviations: the port is `findByEmail` / `create` / version-guarded `update` / `delete` (like Game Sessions) instead of a single `save`, and `deleteExpired` is left for ticket 05. Until ticket 02, signing up again replaces the Pending Sign-up (new code) and wrong tries never end it. `SIGN_UP_CODE_SECRET`: env, else `auth.sign_up_code_secret`; under `netlify dev` a public dev-only constant; deployed without it, sign-up/verify fail closed with 500 (`UnconfiguredSignUpCodeCipher`). `EMAIL_NOT_SENT` still maps to 500 (ticket 04). Contract: the drafted `e4fc66e` lacked the four new codes in `ApiErrorCode` (added); `resend` is `x-implemented: false` until ticket 03, so the parity/Bruno/response tests expect 25 implemented operations and 26 MCP tools (`verify_sign_up` added). Bruno: new `02-verify-sign-up.bru` (code via `{{signUpCode}}` from the outbox); `npm run test:bruno` cannot read the outbox, so its chain now needs that variable set by hand. BDD passes on `dev:local` and `dev:local:postgres`.
