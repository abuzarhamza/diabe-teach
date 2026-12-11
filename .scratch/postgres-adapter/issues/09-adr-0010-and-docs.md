# 09: ADR-0010 and docs

**What to build:** The decision and the setup are written down for the next contributor.
- ADR-0010 "PostgreSQL adapter beside MongoDB": one backend per deployment via `DATABASE_PROVIDER` (MongoDB default, kept permanently); Drizzle; plain column schema, no JSONB; `text[]` for plain string lists; no foreign keys between aggregates; migrations by our build step; System Pack seeded from code; ADR-0003's `concept_chain` applies to MongoDB only; the 2026 Netlify Database changes.
- The architecture guide: every new repository port method needs in-memory, MongoDB and Postgres implementations plus the contract suite; the new settings (`DATABASE_PROVIDER`, `DATABASE_URL` / `NETLIFY_DB_URL`), scripts (`dev:local:postgres`, the real-Postgres flag) and the boundary rule.
- ADR-0002 / ADR-0003 get a short note pointing to ADR-0010. Glossary only if a new term appears.
- The wiki ticket log and environment backlog record the work.

**Blocked by:** 06, 07

**Status:** done

**Spec:** `../spec.md`

- [x] ADR-0010 exists and follows the existing ADR format.
- [x] The architecture guide's adapter rule names all three adapters.
- [x] Every new setting and script is documented where the MongoDB ones are.
- [x] Wiki entries added.

## Comments

**Built (2026-12-11).** Docs only; no code changed.
- **ADR-0010** `docs/adr/0010-postgresql-adapter-beside-mongodb.md`, in the 0009 format (Date / Status / Related, Context, Decision, Consequences): one backend per deployment via `DATABASE_PROVIDER` (MongoDB default, kept permanently); Drizzle pinned at 1.0.0-rc.6; the 22-table column schema (text ids, `timestamptz`, enums, `position`, `text[]`, `has_*` / `calibration_board_row_count`, NUL guard); FKs only inside an aggregate; header-first version-guarded saves that write only what changed (per-instance baseline, hence one repository per runtime); migrations from `db:generate` in `drizzle/migrations/`, applied by our own build step only for `postgres`; the System Pack seeder; `concept_chain` is MongoDB-only; the 2026 Netlify Database change (`@netlify/database`, `NETLIFY_DB_URL`); boundary rule, credential stripper and redact keys; preview data isolation. Its Status says plainly that tickets 01 (transaction spike) and 08 (deploy path) are not built and await the user's approval to deploy, so Postgres runs locally and in tests only.
- **ADR-0002 / ADR-0003:** a short dated note each pointing to ADR-0010 (0003: naming applies to MongoDB only).
- **`docs/agents/api-architecture.md`:** ADR-0009/0010 in the decision-record list; `outbound/postgres/` and `drizzle/migrations/` in the layout; the Postgres boundary rule beside the Mongo one; `Postgres*Repository` in the class list; `DATABASE_PROVIDER` / `DATABASE_URL` / `NETLIFY_DB_URL` and their YAML keys in `loadEnvConfig`; schema conventions, how to change the schema, diff saves and the seeder in §4; §5 step 3 now requires **all three** adapters plus the contract suite; §6 contract suites run on three backends; `test:postgres:real` and `db:generate` in §7; redact keys updated to 14 keys / 42 paths, the Postgres stripper, and a "Postgres lifecycle" row in the event catalogue.
- **README:** `dev:local:postgres`, `test:postgres:real`, `db:generate` in the commands table (beside `dev:local`); ADR-0010 linked. `.env.dev.yaml.example` already documented both keys (02).
- **Glossary:** unchanged; no new domain term (all new words are technical).
- **Wiki:** a ticket-log section with a table of 02–07 and 09 and the pending 01/08; an environment-backlog section (NetlifyDB single session, camelCase columns, NUL bytes, migrations per snapshot field, per-instance baseline, audit findings).

**Checks.** typecheck clean; vitest `--no-file-parallelism` 132 files passed, 1 skipped / 1808 passed, 11 skipped; lint 29 (baseline); lint:boundaries 6 (baseline). No docs test exists for the ADR index or the guide, so these only confirm nothing else moved.
