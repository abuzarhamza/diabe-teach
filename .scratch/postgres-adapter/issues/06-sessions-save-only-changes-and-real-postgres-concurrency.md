# 06: Game Sessions save only what changed; concurrency proven on a real Postgres

**What to build:** Fast saves for a live class, and proof that locking works on a real Postgres server, not only on the in-memory one.
- The Postgres Game Session repository remembers what it loaded and, on save, writes only the rows that changed (most learner actions add or update 1–3 rows), still inside the version-guarded transaction; anything it cannot diff falls back to the whole-session rewrite from 05.
- An opt-in real-Postgres run (Docker `postgres`, enabled by an environment flag, skipped otherwise) of the concurrency-sensitive cases: five concurrent failed sign-ins → one lock (accounts), and the concurrent session-save stampede from the chaos test.

**Blocked by:** 03, 05

**Status:** done

**Spec:** `../spec.md`

- [x] The Game Session contract suite still passes on Postgres (in-memory test Postgres).
- [x] A test through the port shows that saving after one peer vote writes only that vote and the header version (observed via row counts/timestamps, not SQL text).
- [x] With the flag set and Docker running, the account lockout and session stampede cases pass against real Postgres; without the flag they are skipped, not failed.
- [x] How to run the real-Postgres check is documented in the test helper or the architecture guide.
- [x] typecheck, vitest, lint (29), lint:boundaries (6): no worse.

## Comments

**Built (2026-12-11).**
- **Diff save:** `src/adapters/outbound/postgres/game-session-rows.ts` (`GameSessionRows`) builds every child row of a snapshot (the 11 child tables, parents before children), keyed by each table's primary key (read from the Drizzle schema with `getTableConfig`, so no key lists to keep in step). The repository keeps a `WeakMap<GameSession, GameSessionRows>` filled by `findById`/`findByRoomCode` (from the loaded object's `toSnapshot()`), `create` and every successful `update`. `update` keeps 05's order: the version-guarded header `UPDATE … RETURNING` first (row lock, conflict → nothing written), then `writeChangesSince(baseline)`: rows new or different (`util.isDeepStrictEqual`) are written with one `INSERT … ON CONFLICT (pk) DO UPDATE SET <non-key cols> = excluded.*` per changed table. Default READ COMMITTED, as research §2.5 says.
- **Fallback (05's delete-and-reinsert):** a session object with no baseline (loaded by another repository instance or built with `fromSnapshot`), or any baseline row missing from the new snapshot (the domain never removes rows, §1.4). Per-instance WeakMap: wiring (07) should build one repository per runtime so a request's load and save share it; any mismatch is still correct, just heavier.
- `#insertChildren` moved into `GameSessionRows.insertAll` (create and fallback share it).
- **Observed writes:** new Postgres-only cases in `tests/adapters/postgres-game-session-repository.test.ts` compare every session row's `xmin` (row version) before and after a save: one peer vote writes exactly one `chain_peer_votes` row + the header; a changed vote rewrites only that vote; a learner leaving writes only their row; a ruling writes the chain (status), the verdict and the header; a session loaded by another instance is rewritten whole and loses nothing.
- **Real Postgres (opt-in):** `@testcontainers/postgresql` **12.2.2** (dev, pinned). `tests/integration/support/real-postgres-test-server.ts` starts `postgres:17.7-alpine` on a random host port with a `randomBytes` password (never printed), pool of 30 real sessions, applies the migrations, and `stopRealPostgres` stops and removes that container (Ryuk removes it if the process dies). `npm run test:postgres:real` sets `POSTGRES_REAL_TEST=1` and runs (a) the whole instructor account contract with a 4th registration `realPostgresInstructorAccountRepository` (contract `define…` gained an optional `skip`), (b) `tests/chaos/real-postgres-stampede.test.ts`. The stampede scenario moved unchanged into `tests/chaos/support/classroom-stampede.ts` (`runClassroomStampede(sessionRepo)`), shared by the in-memory chaos test. Without the flag: 11 cases skipped. Documented in the helper and in `docs/agents/api-architecture.md` §6.
- **Real run result (Docker 28.3.3):** 41/41 passed in 11.9 s: all 10 account contract cases on real Postgres (incl. five concurrent failed sign-ins → one lock) and the 25-learner stampede (it asserts conflicts really happened and were retried; zero 409s; version 77). Afterwards only the container that existed before the run remained.
- `fullyPopulatedSnapshot`/`firstAnswer`/`populatedCard` moved to `tests/support/game-session-fixtures.ts` (shared by the contract suite and the Postgres-only file).
- MongoDB: untouched.

**Red → green cycles (in order).**
1. Four "writes only…" cases red: every save rewrote ~32 rows (e.g. `expected ['assessment_answers', …(31)] to deeply equal ['chain_peer_votes', 'game_sessions']`); green with `GameSessionRows` + WeakMap baseline. Contract suite (all three backends) stayed green.
2. Fallback case: passed at once (05 behaviour); bit when the no-baseline branch was broken temporarily (`expected ['game_sessions'] to include 'round_board_cells'`). Reverted.
3. Real Postgres: passed at once with the flag; with the header's version predicate removed temporarily, the stampede failed (`expected 0 to be greater than 0`: no conflicts, lost updates). Reverted.

**Checks.** typecheck clean; vitest `--no-file-parallelism` 130 files passed, 1 skipped / 1792 tests passed, 11 skipped; lint 29 (baseline); lint:boundaries 6 (baseline); `npm run test:postgres:real` 41/41. No BDD run (no wiring yet; ticket 07). `npm install` reported audit findings; not investigated whether the new package adds any.
