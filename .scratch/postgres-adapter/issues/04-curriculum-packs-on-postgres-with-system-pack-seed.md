# 04: Curriculum Packs on Postgres, with the System Pack added at startup

**What to build:** A Postgres Curriculum Pack repository behind the existing port, with the pack content in plain tables (research §2.3, about 9 tables: one row per Pack Version plus child tables for semantic domains, Keyword Cards, the Adjudication Rubric, Calibration Examples, assessment questions, survey items, …). Order is kept with `position` columns; short plain-string lists (card aliases, related keyword ids, an example's keyword ids) are `text[]` columns (Q8); a question's four options are four columns; `has_*` flags keep "no assessment / no survey" apart from empty ones.
- Registering a Pack Version writes all its rows in one transaction; pack id + version is unique (duplicate → the existing domain error).
- "Latest version" uses the same version ordering as the MongoDB adapter; listing and archive/unarchive (Pack Archive) behave the same, and archiving only touches the archive columns.
- An idempotent System Pack seed: if `diabe-teach` is missing it is inserted from the existing TypeScript definition; if present nothing changes (Q10).
- No foreign keys to Game Sessions or Instructor Accounts (Q9).

**Blocked by:** 02

**Status:** done

**Spec:** `../spec.md`

- [x] The shared Curriculum Pack repository contract suite gains a Postgres registration and passes unchanged.
- [x] A round-trip of the System Pack (`diabe-teach`) through the Postgres repository deep-equals the original.
- [x] Seeding twice leaves exactly one System Pack version and changes nothing.
- [x] In-memory and MongoDB registrations still pass.
- [x] typecheck, vitest, lint (29), lint:boundaries (6): no worse.

## Comments

**Built (2026-12-11).**
- **Tables (9, no JSONB):** `pack_versions` (PK `(pack_id, version)`, named `pack_versions_pkey`, exported as `PACK_VERSIONS_PKEY`) plus `pack_domains`, `pack_cards`, `pack_rubric_criteria`, `pack_calibration_board_cells` (keyed by `(row, col)`), `pack_calibration_examples`, `pack_calibration_example_path`, `pack_assessment_questions` (`option_0..option_3`, CHECKs on `bloom_level IN (2,3)` and `correct_index 0..3`), `pack_survey_items`. Every child has a cascade FK to its Pack Version (the path rows to their example); none to Game Sessions or Instructor Accounts, and `created_by` is plain text. Order is `position`; `aliases`, `keyword_ids` and `related_keyword_ids` are `text[]`. New enum `adjacency_rule`. Migration `drizzle/migrations/20261211204420_curriculum_packs/`.
- **Deviation from research §2.3:** instead of a `has_calibration_board` boolean, `pack_versions.calibration_board_row_count` (nullable integer). Null = no calibration board (`undefined`); a number keeps the row count, so a board with empty rows (`[[], [...]]`) round-trips too. `has_assessment_instrument` and `has_perception_survey` are booleans as planned. No FK from `pack_cards.domain_id` to `pack_domains` (the research flagged it as unconfirmed; the domain does not need it).
- **Adapter:** `src/adapters/outbound/postgres/postgres-curriculum-pack-repository.ts`, `new PostgresCurriculumPackRepository(db: PostgresDatabase)`. `create` writes all rows in one `db.transaction`; a duplicate (pack id, version) is SQLSTATE 23505 on `pack_versions_pkey` → `PackAlreadyExistsError` (the use case already checks `existsByIdAndVersion` first; this covers a race). `update` writes only the five archive columns. `findById`/`findAll` pick the latest with `PackVersionOrder` (shared with Mongo) after selecting just the keys, then load the chosen version(s) with one select per table. `findAll` lists packs in order of their first `created_at` (Mongo: insertion order); nothing depends on the order. NUL guard on `version` / raw pack ids (`PackId` already refuses non-slugs).
- **Transactions inside adapters (for 05-06):** a Drizzle transaction object typechecks as `PostgresDatabase`, so helpers can take either.
- **Seed (for 07):** `src/adapters/outbound/postgres/postgres-system-pack-seeder.ts`: `new PostgresSystemPackSeeder(db, packs = [DIABE_TEACH_PACK]).seed()` → `{ seededPackIds }`. It calls the repository's extra (non-port) `createIfMissing(pack)`: `INSERT … ON CONFLICT DO NOTHING RETURNING` on `pack_versions`, child rows only when that row was inserted, all in one transaction. So it is idempotent, safe to run concurrently, and never overwrites a stored version (an archived System Pack stays archived). It keys on (id, version): a future `DIABE_TEACH_PACK` 1.1.0 would be added beside 1.0.0. Ticket 07 calls it from `dev:local:postgres` and startup after migrations.
- **MongoDB:** untouched (no Mongo adapter, schema, script or registration changed). The duplicate-version mapping is tested Postgres-only, since Mongo's `create` surfaces its own duplicate-key error and the hard rule forbids changing it.

**Red → green cycles (in order).**
1. Postgres registration in the contract suite with a skeleton adapter: all 7 cases red (`not implemented`); green after the schema, migration and adapter (22/22 in the file).
2. Postgres-only file (`tests/adapters/postgres-curriculum-pack-repository.test.ts`): red on load (seeder module missing). With a skeleton seeder the five repository cases (System Pack round-trip deep-equals, null vs empty extras incl. a board with an empty row, duplicate → `PackAlreadyExistsError` keeping the first, archive touches only archive fields, NUL lookups) passed at once, because the adapter was written whole in cycle 1. To check they bite, I broke the adapter temporarily: aliases read back empty, duplicate mapping off, board row count 0 instead of null → 4 cases red; NUL guard off → the NUL case red with Postgres `22021`. Reverted.
3. Seeder cases (adds when missing; seeding twice leaves one version and keeps an archive made in between; never overwrites a stored `diabe-teach@1.0.0` with another title): red (`not implemented`), green with `PostgresSystemPackSeeder` + `createIfMissing`.

**Checks.** typecheck clean; vitest `--no-file-parallelism` 129 files / 1761 tests passed; lint 29 (baseline); lint:boundaries 6 (baseline); `db:generate` reports no pending schema changes. No BDD run (no wiring yet; ticket 07).
