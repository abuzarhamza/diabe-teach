# 03: Instructor Accounts on Postgres

**What to build:** A Postgres Instructor Account repository behind the existing port, so sign-up, sign-in, lockout and account reads behave exactly as on MongoDB.
- One `instructor_accounts` table: `text` id, unique email, password hash, display name, lockout fields and timestamps as columns.
- Duplicate email → the existing email-already-registered domain error (unique-violation mapped in the adapter).
- Recording a failed sign-in is one atomic `UPDATE … RETURNING`, so concurrent failures count correctly and lock exactly once.
- A migration generated from the schema and committed.

**Blocked by:** 02

**Status:** done

**Spec:** `../spec.md`

- [x] The shared Instructor Account repository contract suite gains a Postgres registration (test Postgres from 02) and passes unchanged, including "five concurrent failed attempts give exactly one lock".
- [x] A malformed or unknown id / email → "not found" (no 500).
- [x] In-memory and MongoDB registrations of the suite still pass.
- [x] typecheck, vitest, lint (29), lint:boundaries (6): no worse.

## Comments

**Built (2026-12-11).**
- **Table:** `instructor_accounts` in `src/adapters/outbound/postgres/schema.ts`: `id` text PK, `email` text not null with the named constraint `instructor_accounts_email_unique` (exported as `INSTRUCTOR_ACCOUNTS_EMAIL_UNIQUE`), `password_hash`, `failed_sign_in_count` integer default 0, `locked_until` and `created_at` timestamptz. No display name: the domain's `InstructorAccountProps` has none, so the ticket's mention of one was not built.
- **Migration:** `drizzle/migrations/20261211203835_instructor_accounts/` (generated with `npm run db:generate -- --name instructor_accounts`).
- **Column naming (for 04-05):** drizzle-kit names columns after the TS keys unless told otherwise (the first generation came out camelCase). I named every column explicitly (`text("password_hash")`) rather than setting `casing: "snake_case"`, because `casing` must then be set identically on drizzle.config.ts *and* every `drizzle()` call (test helper and the production driver from 07); explicit names need neither. Name unique constraints too, so adapters can recognise them.
- **Adapter:** `src/adapters/outbound/postgres/postgres-instructor-account-repository.ts`, `new PostgresInstructorAccountRepository(db: PostgresDatabase)`, query builder only.
  - Duplicate email: Drizzle wraps the driver error in `DrizzleQueryError`; the adapter walks `cause` for SQLSTATE `23505` with `constraint === INSTRUCTOR_ACCOUNTS_EMAIL_UNIQUE` and throws `EmailAlreadyRegisteredError`.
  - `recordFailedSignIn`: one `UPDATE … SET count = CASE …, locked_until = CASE … WHERE id = $1 AND (locked_until IS NULL OR locked_until <= now) RETURNING *`; no row → `findById` fallback (locked or missing), as on Mongo. The lock-until time is computed in TS (`now + LOCK_DURATION_MS`) and sent as a timestamptz parameter, so the 5 / 15-minute rule stays in `InstructorAccount`'s constants.
  - **NUL bytes (for 04-05):** Postgres `text` refuses `\u0000` (error 22021, would be a 500), and sign-in only trims and lower-cases the email (`AccountEmail.normalise`, no shape check). A value containing NUL can never be stored, so lookups by one return null without querying. Session ids (`SessionId.from`) and pack ids from URLs need the same guard.
- **Contract suite:** third registration `postgresInstructorAccountRepository` (test Postgres from 02, cleared in setup), plus one new case for all three backends: malformed id/email (`not-a-uuid`, SQL-ish text, a NUL byte, empty, blank) → null from `findById`, `findByEmail` and `recordFailedSignIn`. The concurrency cases pass, but on NetlifyDB's single shared session they run one after another, so they prove the arithmetic and the WHERE guard, not row locking (Docker Postgres, ticket 06).

**Red → green cycles (in order).**
1. Registration + skeleton adapter: "finds a created account by id and by email" red (`not implemented`); green with insert/select.
2. Duplicate email: red (`DrizzleQueryError` instead of `EmailAlreadyRegisteredError`); green with the 23505 mapping.
3. Counters round-trip: red (`not implemented`); green with `saveSignInCounters`.
4. Concurrent four / five, while-locked, unknown account: red (`not implemented`); green with the single `UPDATE … RETURNING`.
5. Malformed id/email (new case): in-memory and Mongo passed at once; Postgres red (`22021` invalid byte sequence on the NUL value); green with the NUL guard.

**Checks.** typecheck clean; vitest `--no-file-parallelism` 128 files / 1746 tests passed; lint 29 (baseline); lint:boundaries 6 (baseline). No Mongo adapter, schema or script changed; the Mongo and in-memory registrations still pass. No BDD run (no wiring yet; ticket 07).
