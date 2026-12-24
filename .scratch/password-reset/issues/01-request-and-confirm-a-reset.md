# 01: Request a reset, confirm it with the code and a new password

**What to build:** `POST /api/v1/accounts/password-reset` emails an 8-character code to a known email and answers the same 202 for an unknown one. `POST /api/v1/accounts/password-reset/confirm` takes the right code and a new password, sets the password, clears the sign-in lock and answers with the sign-in response. It works the same on MongoDB and PostgreSQL, and under `netlify dev` the code lands in the local outbox.

**Blocked by:** none (the email port, the code source and the bot check exist)

**Status:** done (2026-12-23, `feat/password-reset`)

**Spec:** `../spec.md`

- [x] Domain:
  - the Password Reset aggregate (start, renew, confirm with the right or a wrong code, tries left, 5-day expiry);
  - `InstructorAccount.changePassword`;
  - a glossary entry;
  - ADR-0012.
- [x] Code scrambling: an HMAC-SHA-256 keyed by HKDF from `SIGN_UP_CODE_SECRET` with the label `"password-reset"`, compared in constant time. A sign-up code hash never matches as a reset code, and the reverse.
- [x] `PasswordResetRepositoryPort`:
  - in-memory, MongoDB (`password_resets` with a unique `email` and a TTL on `expiresAt`) and PostgreSQL adapters;
  - for PostgreSQL, one Drizzle migration that adds the `password_resets` table and `instructor_accounts.password_changed_at`;
  - wired in `AppRuntime`;
  - the contract suite run on all three.
- [x] Use cases `RequestPasswordReset` and `ConfirmPasswordReset`; both routes, wrapped by the human-check middleware; 503 `PASSWORD_RESET_UNAVAILABLE` when no email is configured.
- [x] Email template port and the reset-code template; the outbox under `netlify dev`.
- [x] Contract:
  - `openapi.yaml` (the new routes and error codes);
  - regenerated request schemas and `api-docs.html`;
  - Bruno docs;
  - the MCP tools `request_password_reset` and `confirm_password_reset`;
  - the parity, contract and drift tests updated.
- [x] Handler tests:
  - identical 202 bodies for known and unknown emails, with no email sent for the unknown one;
  - the confirm answers;
  - afterwards the old password fails, the new one works and the lock is cleared;
  - nothing sensitive is logged.
- [x] BDD `password-reset-journey.feature` passes on `dev:local` and on `dev:local:postgres`, run one at a time.
- [x] Full Vitest, typecheck and lint at the baseline.
