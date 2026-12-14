# ADR-0010: PostgreSQL Adapter Beside MongoDB

- **Date:** 2026-12-11
- **Status:** Accepted. The local and test parts are built (postgres-adapter tickets 02-07). The deployed driver and the build-time migration step are decided in principle but not built yet: tickets 01 (transaction spike on a deploy preview) and 08 (deploy path) wait for the user's approval to deploy.
- **Related:** ADR-0002 (Hexagonal DDD, MongoDB persistence), ADR-0003 (`concept_chain` database naming), ADR-0005 (npm-first dependencies), ADR-0007 (Instructor Accounts)
- **Spec:** `.scratch/postgres-adapter/spec.md` (decisions Q1-Q13); research note `.scratch/research/postgres-relational-schema-migration.md`

## Context

The API could only store its data in MongoDB (ADR-0002), so every deployment needed a MongoDB cluster, even on Netlify, which now offers a managed PostgreSQL database (Netlify Database, built on Neon). The data also had no relational shape that SQL tools or analysts could query.

Netlify Database changed in 2026: the legacy beta (`@netlify/neon`, `NETLIFY_DATABASE_URL`) no longer creates databases. The generally available product uses `@netlify/database` and the `NETLIFY_DB_URL` variable, and its local development server is `@netlify/database-dev` (an in-memory PGlite Postgres).

## Decision

### 1. One backend per deployment, MongoDB by default and kept permanently

- `DATABASE_PROVIDER` = `mongo` | `postgres` (YAML `database.provider` in `.env.dev.yaml`; the env var wins; case-insensitive) picks the store behind the three repositories. It defaults to `mongo`, so a deployment that sets nothing behaves exactly as before.
- An unknown value, or `postgres` without a connection string, stops `AppRuntime.loadEnvConfig` with an error naming the setting, so a typo never falls back to MongoDB silently.
- The Postgres connection string is read from `DATABASE_URL`, then Netlify Database's `NETLIFY_DB_URL`, then YAML `postgres.url`, and only when the provider is `postgres`.
- Only the construction of the three repositories differs (`AppRuntime.buildProductionDependencies`); every other dependency is shared. Nothing is ever written to both databases. A Postgres deployment opens no MongoDB connection; a MongoDB deployment needs no Postgres.
- MongoDB is **not** deprecated. Its adapters, mongoose schemas, `dev:local`, `test:bdd:mongodb` and contract-suite registrations stay unchanged, and Postgres is a permanent option beside it (Q6).

### 2. Drizzle ORM, pinned exactly

- `drizzle-orm` and `drizzle-kit` are pinned to **`1.0.0-rc.6`** (the v1 line Netlify's docs use; no `^`/`~`, so a breaking release candidate cannot slip in). `pg` (node-postgres) is the driver today.
- The schema is defined once in TypeScript, `src/adapters/outbound/postgres/schema.ts`. Every column is named explicitly in `snake_case` (no `casing` option to keep in step across configs), and unique constraints are named so adapters can recognise them.
- Adapters are written against Drizzle's generic Postgres type (`PostgresDatabase`, `src/adapters/outbound/postgres/postgres-database.types.ts`), so tests use node-postgres over the local test Postgres and production can use whichever driver ticket 01 proves. They use the query builder; raw `execute()` rows are untyped.
- `PostgresConnectionManager` (`src/adapters/outbound/postgres/postgres-connection-manager.ts`) caches one Drizzle database and pool per URL. Its private `#open` is the **only** place the driver is chosen, so ticket 08 swaps the driver there and nowhere else.

### 3. A plain column schema, no JSONB

- 22 tables: `instructor_accounts`; `pack_versions` plus 8 pack child tables; `game_sessions` plus 11 session child tables. Ids are `text` (not `uuid`, so a malformed id is "not found", not a 500), timestamps are `timestamptz`, the domain's closed unions are Postgres enums, and every observable list order is a `position` column.
- Short ordered lists of plain strings (card aliases, a chain's keyword ids and step rationales, related keyword ids) are `text[]` columns (Q8).
- "Absent" is kept apart from "empty" with `has_*` flags, or with a nullable count where that round-trips better (`pack_versions.calibration_board_row_count`: null means no calibration board, a number keeps boards with empty rows).
- Postgres `text` refuses the NUL byte (SQLSTATE 22021). A lookup by an id, email or Room Code containing `\u0000` returns "not found" without querying, as MongoDB does.

### 4. Foreign keys only inside an aggregate

Child rows reference their own aggregate's parent with `ON DELETE CASCADE`. There are no foreign keys between Game Sessions, Pack Versions and Instructor Accounts; aggregates reference each other by id (ADR-0002, Q9).

### 5. Sessions: optimistic concurrency and saves that write only what changed

- A session save is one transaction whose **first** statement is `UPDATE game_sessions ... SET version = version + 1 WHERE id = $1 AND version = $2`. No row updated → `ConcurrentUpdateConflictError` inside the transaction (nothing written), which `GameSessionUpdateRetrier` already retries.
- After the guard, only rows that changed since the session was loaded are written (`INSERT ... ON CONFLICT (pk) DO UPDATE`), so a vote writes one vote row and the header. The baseline is kept per repository instance (a `WeakMap` from the loaded `GameSession`), so `AppRuntime` builds one Postgres repository of each kind per runtime. A session with no baseline is rewritten whole (delete and reinsert), which is heavier but still correct.
- Loads run in one repeatable-read, read-only transaction, so a concurrent save is never half seen. A wrong password is counted with one atomic `UPDATE ... RETURNING`, as on MongoDB.
- Unique violations (SQLSTATE 23505) map to the existing domain errors where one exists (email taken, Pack Version exists). Duplicate session ids and Room Codes have no domain error on any backend and surface as the database error.

### 6. Migrations generated from the schema, applied by our own step

- Migration files are SQL generated by `npm run db:generate` (`drizzle-kit generate`) and committed in `drizzle/migrations/` (one folder per migration), outside Netlify's managed `netlify/database/migrations` folder (Q7). A schema change is therefore a reviewed migration file.
- Locally and in tests, Drizzle's migrator applies them (`dev:local:postgres`, the test Postgres helpers).
- Deployed, the build will apply them with `drizzle-kit migrate` **only** when `DATABASE_PROVIDER=postgres`, so MongoDB deployments run no migration and provision no database. This is ticket 08, not yet built. Netlify-managed migrations are left for if Postgres ever becomes the main backend.

### 7. The System Pack is seeded from code

`PostgresSystemPackSeeder` inserts the built-in `diabe-teach` pack from its TypeScript definition (`DIABE_TEACH_PACK`) if that Pack Version is missing: `INSERT ... ON CONFLICT DO NOTHING` on `pack_versions`, child rows only when that row was inserted, all in one transaction. It is idempotent, safe to run concurrently, and never overwrites a stored version (an archived System Pack stays archived) (Q10). `dev:local:postgres` runs it after the migrations; the deployed start-up call is ticket 08's.

### 8. Database naming

ADR-0003's `concept_chain` database name applies to **MongoDB only**. For Postgres the database is whatever the provider gives (Netlify Database creates its own) (Q12).

### 9. Boundaries, logs and data protection

- The dependency-cruiser rule `postgres-isolated-to-postgres-adapter` allows `drizzle-orm`, `drizzle-kit`, `pg`, `pg-pool`, `@neondatabase/serverless`, `@electric-sql/pglite`, `@netlify/database` and `@netlify/database-dev` only in `src/adapters/outbound/postgres/`. Its twin `mongodb-isolated-to-mongo-adapter` keeps `mongodb` / `mongoose` in `src/adapters/outbound/mongo/` (mongo-adapter-folder 01, 2026-12-13).
- `PostgresCredentialStripper` removes `postgres(ql)://user:password@` from logged errors, after the MongoDB stripper, and `postgresUrl`, `databaseUrl` and `url` are logger redact keys. The connection manager never logs the URL.
- Deploy previews must not receive copies of production learner data: preview database branching is turned off, or previews run on MongoDB (Q11; confirmed in ticket 08). Netlify Database's free-plan limits (5 GB, 48 compute units, sleep after 5 minutes) are accepted for the trial.

### 10. Every repository port method has three adapters

Each repository port has an in-memory, a MongoDB and a Postgres adapter, and one shared contract suite (`tests/adapters/*.contract.test.ts`) runs against all three. A new port method needs all three implementations and a contract case.

## Consequences

- **Positive:** an operator can run on Netlify Database alone; the data is in ordinary tables that SQL can query; the domain, ports, HTTP contract and web app did not change; MongoDB deployments are untouched; the shared contract suites keep the backends from drifting apart.
- **Testing:** `@netlify/database-dev`'s in-memory Postgres is **one session shared by every connection**, so tests use one connection and concurrency there runs serialised. Row locking is proven on a real Postgres in Docker with `npm run test:postgres:real` (`@testcontainers/postgresql`, opt-in via `POSTGRES_REAL_TEST=1`). `dev:local:postgres` puts a relay in front of it that admits one client connection at a time.
- **Costs:** three adapters to keep in step; every new snapshot field now also needs a schema change and a migration; Drizzle v1 is still a release candidate; a sleeping free-plan database makes the first request after idle slow.
- **Open (needs the user's approval to deploy):** ticket 01 must prove that the chosen driver runs interactive transactions (begin, several statements, rollback) inside a deployed Netlify Function. Drizzle's Netlify Database adapter is tried first; Drizzle on Neon's WebSocket pool (`neon-serverless`) is the fallback. Ticket 08 then wires that driver into `PostgresConnectionManager`, adds the build-time migration step and any `external_node_modules` change, and confirms preview data isolation. Until then, `DATABASE_PROVIDER=postgres` is supported locally and in tests only.
