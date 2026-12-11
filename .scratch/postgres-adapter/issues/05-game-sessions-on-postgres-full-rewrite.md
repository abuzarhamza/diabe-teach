# 05: Game Sessions on Postgres (whole-session save)

**What to build:** A Postgres Game Session repository behind the existing port, so a whole Game Session round-trips through plain tables (research §2.4, about 12 tables): a header row (unique Room Code, mode, phase, timers, owner, pack id/version, `version`) and child tables for participants, board cells keyed by row/column, Concept Chains and their steps, peer votes, Instructor Final Rulings/verdicts, Assessment Attempts and answers ("I don't know" = null selected index), survey responses and ratings, and phase history. Child rows carry the session id and cascade on delete; no foreign keys to packs or accounts (Q9). Ids are `text`.
- Load reads the header and its children and rebuilds the existing session snapshot; the domain is unchanged.
- Create inserts everything in one transaction; duplicate id / Room Code → the existing domain errors.
- Save is one interactive transaction whose **first** statement is `UPDATE … SET version = version + 1 WHERE id = … AND version = expected`; no row → the existing concurrent-update conflict error (the existing retrier handles it). Then the child rows are rewritten (delete and reinsert) in the same transaction.

**Blocked by:** 02

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] The shared Game Session repository contract suite gains a Postgres registration and passes unchanged, including "every field of a fully populated session", the stale-save conflict and duplicate Room Code.
- [ ] A stale save leaves the stored session untouched (no child row changed).
- [ ] A malformed or unknown session id / Room Code → "not found" (no 500).
- [ ] In-memory and MongoDB registrations still pass.
- [ ] typecheck, vitest, lint (29), lint:boundaries (6): no worse.
