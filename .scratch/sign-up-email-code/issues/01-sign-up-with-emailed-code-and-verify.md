# 01: Sign up with an emailed code, then verify

**What to build:** `POST /api/v1/accounts/sign-up` stores a Pending Sign-up and emails an 8-digit code instead of creating the Instructor Account; `POST /api/v1/accounts/sign-up/verify` with the right code creates the Instructor Account and returns the Account Token (today's sign-up response); a wrong code answers 400 `SIGN_UP_CODE_WRONG`. Works the same on MongoDB and PostgreSQL. Under `netlify dev` the code lands in the local outbox. An email that already has an account answers 409 with no email sent.

**Blocked by:** transactional-email 01 (`EmailSenderPort` and its adapters)

**Status:** ready-for-agent

**Spec:** `../spec.md` · **Contract:** drafted in commit `e4fc66e` (branch `docs/sign-up-email-code-openapi`); bring it in with this ticket.

**Release note:** do not deploy before the web "Enter your code" screen exists (separate web spec): the live app expects sign-up to sign the teacher in.

- [ ] Domain: Pending Sign-up aggregate (start, verify right/wrong, tries left) with an 8-digit code from a secure random port (fixed in tests); glossary entry; ADR "Instructor Accounts are created only after an emailed code".
- [ ] Code stored as HMAC-SHA-256 with `SIGN_UP_CODE_SECRET` plus an AES-256-GCM ciphertext (needed by resend, ticket 03); constant-time compare.
- [ ] `PendingSignUpRepositoryPort` with in-memory, MongoDB (`pending_sign_ups` collection, unique email, TTL index on `expires_at`) and PostgreSQL (one Drizzle migration with the full `pending_sign_ups` table, plain columns, `expires_at` index) adapters; `AppRuntime` wiring by `DATABASE_PROVIDER`; `pending-sign-up-repository.contract.test.ts` on all three (and the opt-in real Postgres run).
- [ ] Use cases `StartSignUp` and `VerifySignUp`; the sign-up route answers 202 `{ status: "code-sent", resendAfterSec }`; the new verify route answers 201 / 400 / 404 / 409.
- [ ] Contract from `e4fc66e`, regenerated request schemas, Bruno docs, MCP tools and the contract/drift tests all agree.
- [ ] Handler tests with the fake email sender; nothing sensitive logged (`"sign-up code sent"` with message id only).
- [ ] BDD `teacher-account-journey.feature` signs up, reads the code from `.netlify/dev-outbox.jsonl`, verifies, signs in; other features that create teachers go through it; passes on `dev:local` and `dev:local:postgres`.
