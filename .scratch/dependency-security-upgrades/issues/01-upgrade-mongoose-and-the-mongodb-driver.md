# 01: Upgrade mongoose and the MongoDB driver

**What to build:** The backend runs on `mongoose` 9.13.4 and the `mongodb` driver 7.9, and local development and tests on `mongodb-memory-server` 12, with MongoDB behaving exactly as before and its critical advisories gone.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] `mongoose` ^9.13.4, `mongodb` ^7.9.1, `mongodb-memory-server` ^12.0.0; one `mongodb` driver version installed.
- [x] Any driver-7 breaking change fixed only inside `src/adapters/outbound/mongo/`.
- [x] MongoDB contract registrations and MongoDB adapter tests pass; full vitest same counts (1808 passed, 11 skipped).
- [x] All five BDD features pass on `dev:local`, one at a time.
- [x] typecheck, lint (27), lint:boundaries (6) no worse; `npm audit` before/after recorded; the mongoose/mongodb advisories gone.

## Comments

**Built (2026-12-13).**
- `mongoose` 9.11.4 → **9.13.4**; `mongodb` ^6.13.0 (6.21.0 installed) → **~7.9.1**; `mongodb-memory-server` 11.3.0 → **12.0.0** (dev).
- `npm install mongodb@^7.9.1` first resolved 7.10.0 next to mongoose's own `~7.9` (7.9.1): two drivers. Pinned the direct dependency to `~7.9.1` so exactly one driver (7.9.1) is installed and bundled. 7.9.1 is outside the advisory range (`3.3.3 - 7.9.0-dev…`). Revisit when mongoose moves to driver 7.10.
- No source change was needed: driver 7 broke nothing the adapter uses.
- `npm audit`: before 69 (critical 8, high 16, moderate 41, low 4) → after 65 (**critical 4**, high 16, moderate 41, low 4). No `mongo*` package is listed any more.

**Checks.** typecheck clean; MongoDB contract registrations + MongoDB adapter tests 124 passed / 10 skipped (5 files); full vitest 132 files passed, 1 skipped / 1808 passed, 11 skipped; lint 27; lint:boundaries 6. BDD on `dev:local` (in-memory MongoDB, new driver), one feature at a time: assessment 8/8, classroom 29/29, solo 9/9, survey 7/7, teacher-account 16/16.
