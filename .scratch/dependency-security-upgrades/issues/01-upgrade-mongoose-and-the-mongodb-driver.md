# 01: Upgrade mongoose and the MongoDB driver

**What to build:** The backend runs on `mongoose` 9.13.4 and the `mongodb` driver 7.9, and local development and tests on `mongodb-memory-server` 12, with MongoDB behaving exactly as before and its critical advisories gone.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] `mongoose` ^9.13.4, `mongodb` ^7.9.1, `mongodb-memory-server` ^12.0.0; one `mongodb` driver version installed.
- [ ] Any driver-7 breaking change fixed only inside `src/adapters/outbound/mongo/`.
- [ ] MongoDB contract registrations and MongoDB adapter tests pass; full vitest same counts (1808 passed, 11 skipped).
- [ ] All five BDD features pass on `dev:local`, one at a time.
- [ ] typecheck, lint (27), lint:boundaries (6) no worse; `npm audit` before/after recorded; the mongoose/mongodb advisories gone.
