# 06: Game Sessions save only what changed; concurrency proven on a real Postgres

**What to build:** Fast saves for a live class, and proof that locking works on a real Postgres server, not only on the in-memory one.
- The Postgres Game Session repository remembers what it loaded and, on save, writes only the rows that changed (most learner actions add or update 1–3 rows), still inside the version-guarded transaction; anything it cannot diff falls back to the whole-session rewrite from 05.
- An opt-in real-Postgres run (Docker `postgres`, enabled by an environment flag, skipped otherwise) of the concurrency-sensitive cases: five concurrent failed sign-ins → one lock (accounts), and the concurrent session-save stampede from the chaos test.

**Blocked by:** 03, 05

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] The Game Session contract suite still passes on Postgres (in-memory test Postgres).
- [ ] A test through the port shows that saving after one peer vote writes only that vote and the header version (observed via row counts/timestamps, not SQL text).
- [ ] With the flag set and Docker running, the account lockout and session stampede cases pass against real Postgres; without the flag they are skipped, not failed.
- [ ] How to run the real-Postgres check is documented in the test helper or the architecture guide.
- [ ] typecheck, vitest, lint (29), lint:boundaries (6): no worse.
