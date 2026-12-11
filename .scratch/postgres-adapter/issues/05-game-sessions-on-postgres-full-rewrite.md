# 05: Game Sessions on Postgres (whole-session save)

**What to build:** A Postgres Game Session repository behind the existing port, so a whole Game Session round-trips through plain tables (research §2.4, about 12 tables): a header row (unique Room Code, mode, phase, timers, owner, pack id/version, `version`) and child tables for participants, board cells keyed by row/column, Concept Chains and their steps, peer votes, Instructor Final Rulings/verdicts, Assessment Attempts and answers ("I don't know" = null selected index), survey responses and ratings, and phase history. Child rows carry the session id and cascade on delete; no foreign keys to packs or accounts (Q9). Ids are `text`.
- Load reads the header and its children and rebuilds the existing session snapshot; the domain is unchanged.
- Create inserts everything in one transaction; duplicate id / Room Code → the existing domain errors.
- Save is one interactive transaction whose **first** statement is `UPDATE … SET version = version + 1 WHERE id = … AND version = expected`; no row → the existing concurrent-update conflict error (the existing retrier handles it). Then the child rows are rewritten (delete and reinsert) in the same transaction.

**Blocked by:** 02

**Status:** done

**Spec:** `../spec.md`

- [x] The shared Game Session repository contract suite gains a Postgres registration and passes unchanged, including "every field of a fully populated session", the stale-save conflict and duplicate Room Code.
- [x] A stale save leaves the stored session untouched (no child row changed).
- [x] A malformed or unknown session id / Room Code → "not found" (no 500).
- [x] In-memory and MongoDB registrations still pass.
- [x] typecheck, vitest, lint (29), lint:boundaries (6): no worse.

## Comments

**Built (2026-12-11).**
- **Tables (12, no JSONB):** `game_sessions` (PK `id`, named unique `game_sessions_room_code_unique` exported as `GAME_SESSIONS_ROOM_CODE_UNIQUE`, the six timer columns nullable, `active_round_number` CHECK 1/2, `version` integer default 0) plus `session_participants`, `round_boards`, `round_board_cells` (keyed by `(round_number, row, col)`, a copy of the card, `aliases text[]`), `concept_chains` (`keyword_ids` and `step_rationales` as `text[]`), `concept_chain_path`, `chain_peer_votes` (PK per voter), `chain_verdicts` (0..1 per chain), `assessment_attempts`, `assessment_answers` (`selected_index` null = "I don't know", CHECK 0..3), `survey_responses`, `survey_ratings` (CHECK 1..5). Seven new enums (`session_mode`, `adjudication_mode`, `phase_identifier`, `assessment_stage`, `chain_status`, `peer_vote_decision`, `verdict_decided_by`). Order is `position` everywhere a list or Map order is observable (also on `round_boards`). Every child cascades to its own parent (session, board, chain, attempt or response); no FK to packs or accounts. Migration `drizzle/migrations/20261211205156_game_sessions/`.
- **Deviations from research §2.4:** no FK from `concept_chains.participant_id` to `session_participants` (the domain owns that invariant, and a cross-child FK would make the delete-and-reinsert order matter); `round_boards` gained a `position`. Optional fields (`PeerVote.comment`, verdict `feedback`/`qualityScore`, survey `comments`) are nullable columns read back as absent keys. The ticket's "phase history" was not built: the snapshot has no such field.
- **Adapter:** `src/adapters/outbound/postgres/postgres-game-session-repository.ts`, `new PostgresGameSessionRepository(db: PostgresDatabase)`, query builder only.
  - **Load:** one `repeatable read`, read-only transaction: header select, then one select per child table (11), so a concurrent save is never half seen. Plain selects, not RQB (research §2.5's fallback); `timestamptz` comes back as `Date` with node-postgres (the "every field" case proves it).
  - **Create:** one transaction, header at version 0, then bulk inserts per non-empty child table.
  - **Update:** one `db.transaction`; the **first** statement is `UPDATE game_sessions SET <header>, version = version + 1 WHERE id = $1 AND version = $2 RETURNING id`. No row → `ConcurrentUpdateConflictError` thrown inside the transaction (nothing written). Then delete the five top-level child tables' rows for the session (grandchildren go by cascade) and reinsert everything. **Ticket 06** replaces the delete-and-reinsert with a diff; the header-first order and lock order must stay.
  - NUL guard on session id / Room Code (lookups → null; an update of such an id → conflict).
- **Duplicate id / Room Code:** there is no domain error for either (Mongo surfaces its E11000 error, in-memory replaces silently), so nothing was mapped: Postgres rejects with its 23505 error and keeps the first session, writing none of the second's rows. Tested Postgres-only in `tests/adapters/postgres-game-session-repository.test.ts` (ticket 04 precedent). If a domain error is wanted later, map 23505 on `game_sessions_pkey` / `GAME_SESSIONS_ROOM_CODE_UNIQUE`.
- **Contract suite:** Postgres registration; "legacy" seeds go through `create` (shared helper `seedThroughCreate`, also used by in-memory) since a new Postgres store holds no pre-versioning rows. Two new cases for all three backends: a stale save of a fully populated session leaves every row as the first save stored it; unknown/malformed id or Room Code (non-UUID, zero UUID, SQL-ish, NUL byte, empty) → null. Concurrency still runs on NetlifyDB's single shared session: no row-lock proof until ticket 06's Docker run.
- **MongoDB:** untouched (no Mongo adapter, schema, script or registration changed; its registration passes the new cases too).

**Red → green cycles (in order).**
1. Postgres registration + skeleton adapter: all 18 Postgres cases red (`not implemented`); green after schema, migration and adapter (54/54 in the file).
2. New contract cases (stale save keeps every row; unknown/malformed ids): passed at once on all three backends, as the adapter was written whole. To check they bite, I broke the adapter temporarily: NUL guard off → red with Postgres `22021`; children rewritten outside and before the guarded update → both stale-save cases red. (The first draft of the stale case used `leave` on a learner who had already left, so it changed no row and did not bite; changed to `addParticipant`.) Reverted.
3. Postgres-only duplicates: passed at once; with the header insert made `ON CONFLICT DO NOTHING` the duplicate-id case went red ("promise resolved instead of rejecting"). Reverted.

**Checks.** typecheck clean; vitest `--no-file-parallelism` 130 files / 1787 tests passed; lint 29 (baseline); lint:boundaries 6 (baseline); `db:generate` reports no pending schema changes. No BDD run (no wiring yet; ticket 07).
