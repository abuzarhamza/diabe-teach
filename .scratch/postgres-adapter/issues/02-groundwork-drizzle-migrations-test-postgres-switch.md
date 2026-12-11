# 02: Groundwork: Drizzle, migrations, the test Postgres and the provider switch

**What to build:** Everything the Postgres adapters stand on, with MongoDB still the only backend the app builds.
- Drizzle ORM and drizzle-kit added at one exact pinned version (the v1 release-candidate line Netlify's docs use); an empty Drizzle schema in the outbound adapter layer and the first generated, committed migration. Migration files live outside Netlify's managed migrations folder (Q7).
- A Postgres test-server helper beside the MongoDB one: starts Netlify's in-memory Postgres (`@netlify/database-dev`, dev dependency), applies the migrations, empties the tables between tests, stops cleanly. Adapters are written against Drizzle's generic Postgres database type so tests can use the local wire-protocol connection and production can use the driver ticket 01 picks.
- A dependency-cruiser rule: Drizzle, the Postgres driver packages and Netlify Database packages may be imported only in the outbound adapter layer.
- The runtime's environment loader reads `DATABASE_PROVIDER` (`mongo` default | `postgres`), an equivalent YAML dev-config key, and the Postgres URL (`DATABASE_URL`, falling back to `NETLIFY_DB_URL`). Unknown provider → startup error; `postgres` without a URL → startup error naming the variables. With `mongo` nothing about MongoDB config changes. The app keeps building the MongoDB repositories regardless (wiring is ticket 07).

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] Config tests: default `mongo`; `postgres` + `DATABASE_URL`; `DATABASE_URL` preferred over `NETLIFY_DB_URL`; `postgres` without a URL → error naming the variables; unknown provider → error; MongoDB settings unchanged.
- [x] A smoke test starts the test Postgres, applies the migrations and runs a query through Drizzle.
- [x] `lint:boundaries` passes with the new rule (baseline 6) and fails if a Drizzle import is placed outside the outbound adapter layer (proved once, then reverted).
- [x] Versions pinned exactly (no `^`/`~`).
- [x] All MongoDB tests, `dev:local` and `test:bdd:mongodb` unchanged.
- [x] typecheck, vitest (`--no-file-parallelism`), lint (29), lint:boundaries: no worse.

## Comments

**Built (2026-12-11).**
- **Versions, pinned exactly:** `drizzle-orm` and `drizzle-kit` **1.0.0-rc.6** (npm `rc` tag; the v1 line Netlify's docs point at with `@beta`, whose newest build is 1.0.0-beta.22, older than rc.6). `pg` 8.23.1 (dependency), `@types/pg` 8.23.1, `@netlify/database-dev` 1.0.2 (dev).
- **Schema:** `src/adapters/outbound/postgres/schema.ts`, empty for now. Tickets 03-05 add tables there.
- **Generic type:** `PostgresDatabase` = `PgAsyncDatabase<PgQueryResultHKT>` in `src/adapters/outbound/postgres/postgres-database.types.ts`. node-postgres, netlify-db, neon-serverless and pglite databases all extend `PgAsyncDatabase`, so adapters take this type whatever driver ticket 01 picks. With the generic result type, raw `db.execute()` rows are `unknown`: adapters should use the query builder.
- **Migrations:** `drizzle/migrations/` at the repo root, outside `netlify/database/migrations` (Q7). `drizzle.config.ts` sits at the root (`dialect: postgresql`, schema above, `out: ./drizzle/migrations`). The first migration is `20261211203154_baseline` (empty; drizzle-kit refuses to generate from an empty schema, so it was made with `--custom`). drizzle-kit v1 writes one folder per migration (`<timestamp>_<name>/migration.sql` + `snapshot.json`), which NetlifyDB's own `applyMigrations` could also read, but tests use Drizzle's migrator so they apply files the same way the build step (ticket 08, `drizzle-kit migrate`) will. Tracking table: `drizzle.__drizzle_migrations`.
- **npm script:** `npm run db:generate` (`drizzle-kit generate`; needs no database). No migrate script yet: applying is ticket 07 (dev) and 08 (build).
- **Test Postgres:** `tests/integration/support/postgres-test-server.ts`: `startPostgresTestServer()` (URL), `getPostgresTestDatabase()` (node-postgres Drizzle db, migrations applied), `getPostgresTestDatabaseForAdapters()` (same db as `PostgresDatabase`; compile-time proof it fits), `clearPostgresTestDatabase()` (truncates every `public` table, restart identity, cascade), `stopPostgresTestServer()`. Driver to the test Postgres: **node-postgres** over NetlifyDB's wire-protocol gateway (not `drizzle-orm/pglite`, so tests use a real TCP driver like production).
- **Important for 03-06:** NetlifyDB's PGlite is **one session shared by every connection**. Checked by hand: connection B saw connection A's uncommitted insert and B's `rollback` undid it. So the helper's pool has `max: 1`; concurrent operations run one at a time on it, and the "five concurrent failed sign-ins" or the save stampede only prove real locking on Docker Postgres (ticket 06).
- **Config:** `RuntimeEnvConfig` gains `databaseProvider` (`"mongo" | "postgres"`, type `DatabaseProvider`) and `postgresUrl`. Order: `DATABASE_PROVIDER` then YAML `database.provider`, default `mongo`, case-insensitive. URL: `DATABASE_URL`, then `NETLIFY_DB_URL`, then YAML `postgres.url`; read only for postgres. Unknown provider and postgres without a URL throw from `AppRuntime.loadEnvConfig` (so from `buildProductionDependencies` at startup). `.env.dev.yaml.example` documents both keys. `buildProductionDependencies` still always builds the Mongo repositories (wiring is ticket 07). The credential stripper/redaction for the URL is ticket 07.
- **Boundary rule:** `postgres-isolated-to-outbound-adapters` in `.dependency-cruiser.cjs`: drizzle-orm, drizzle-kit, pg, pg-pool, @neondatabase/serverless, @electric-sql/pglite, @netlify/database, @netlify/database-dev only in `src/adapters/outbound`. Proved once: a drizzle-orm import in `src/application/` and a pg import in `netlify/functions/` both raised it (9 violations), then removed (back to 6). `tests/`, `scripts/` and `drizzle.config.ts` are not cruised.

**Red → green cycles (in order).**
1. Config: default provider is `mongo`: red (`undefined`), green.
2. `postgres` + `DATABASE_URL`: red (`'mongo'` instead of `'postgres'`), green.
3. `NETLIFY_DB_URL` fallback, `DATABASE_URL` preferred: red (`undefined` URL), green.
4. `postgres` without a URL → error naming both variables: red (did not throw), green.
5. Unknown provider → error: red (did not throw), green.
6. YAML `database.provider` / `postgres.url`, env wins: red (`'mongo'`), green.
7. MongoDB settings unchanged under either provider: passed at once (characterisation of untouched behaviour).
8. Smoke test (start NetlifyDB, apply migrations, query through Drizzle; still usable after clearing): red (helper module missing), green.

**Checks.** typecheck clean; vitest `--no-file-parallelism` 128 files / 1734 tests passed; lint 29 (baseline); lint:boundaries 6 (baseline). MongoDB: no Mongo adapter, schema, script or test changed; `dev:local` started and `test:bdd:mongodb teacher-account-journey` passed (16 scenarios) as a spot check; the other features were not rerun.
