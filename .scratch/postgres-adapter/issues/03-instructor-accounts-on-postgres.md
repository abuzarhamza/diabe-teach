# 03: Instructor Accounts on Postgres

**What to build:** A Postgres Instructor Account repository behind the existing port, so sign-up, sign-in, lockout and account reads behave exactly as on MongoDB.
- One `instructor_accounts` table: `text` id, unique email, password hash, display name, lockout fields and timestamps as columns.
- Duplicate email → the existing email-already-registered domain error (unique-violation mapped in the adapter).
- Recording a failed sign-in is one atomic `UPDATE … RETURNING`, so concurrent failures count correctly and lock exactly once.
- A migration generated from the schema and committed.

**Blocked by:** 02

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] The shared Instructor Account repository contract suite gains a Postgres registration (test Postgres from 02) and passes unchanged, including "five concurrent failed attempts give exactly one lock".
- [ ] A malformed or unknown id / email → "not found" (no 500).
- [ ] In-memory and MongoDB registrations of the suite still pass.
- [ ] typecheck, vitest, lint (29), lint:boundaries (6): no worse.
