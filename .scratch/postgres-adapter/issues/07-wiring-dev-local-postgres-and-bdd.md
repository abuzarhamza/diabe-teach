# 07: Wire Postgres into the app, add dev:local:postgres, run BDD on Postgres

**What to build:** A developer can run the whole app on Postgres locally, and every BDD feature passes on it.
- With `DATABASE_PROVIDER=postgres` the runtime builds the three Postgres repositories (and no MongoDB connection); with `mongo` (default) nothing changes.
- A Postgres connection manager caches one Drizzle instance and pool per URL and is released after each invocation under `netlify dev` (like the MongoDB worker release). The local driver connects to the URL given; the deployed driver choice is ticket 08.
- A Postgres credential stripper beside the MongoDB one, and the Postgres URL in the logger's redact keys: no password in any log.
- `npm run dev:local:postgres`: starts the in-memory Postgres, applies migrations, adds the System Pack, runs `netlify dev` with `DATABASE_PROVIDER=postgres`; stopped by the existing stop command. `test:bdd:postgres` is documented as `test:bdd` against it.

**Blocked by:** 03, 04, 05

**Status:** done

**Spec:** `../spec.md`

- [x] Runtime test: `postgres` builds the Postgres repositories; `mongo` builds the MongoDB ones (unchanged).
- [x] Log test: a Postgres URL with a password never appears in logged config.
- [x] Every BDD feature passes on `dev:local:postgres`, one feature per run, sequentially.
- [x] `dev:local` (MongoDB) and the MongoDB BDD run are unchanged; a sample of features re-run on it still pass.
- [x] Servers stopped with the project's stop command (never `pkill`).
- [x] typecheck, vitest, lint (29), lint:boundaries (6): no worse.

## Comments

**Built (2026-12-11).**
- **Runtime:** `AppRuntime.buildProductionDependencies` picks the three repositories by `config.databaseProvider`. `mongo` builds exactly what it did (same `fromConfig` calls). `postgres` builds one `PostgresCurriculumPackRepository`, `PostgresGameSessionRepository` and `PostgresInstructorAccountRepository` per runtime (so ticket 06's per-instance diff baseline is shared by a request's load and save) and opens no MongoDB connection.
- **`PostgresConnectionManager`** (`src/adapters/outbound/postgres/postgres-connection-manager.ts`): one Drizzle database + `pg` Pool per URL, lazy, `closeAll()`; a pool `error` listener so a dropped idle connection never crashes the process. **The driver lives only in its `#open`** (node-postgres `drizzle-orm/node-postgres`): ticket 08 swaps it there. Pool: 10 connections / 10 s idle by default; under `NETLIFY_DEV=true` 1 connection / 1 s idle (`AppRuntime.#postgresPoolOptions`).
- **Repositories take `PostgresDatabaseSource`** (`PostgresDatabase | () => PostgresDatabase`, in `postgres-database.types.ts`). The runtime passes a function, read on every call (private getter `#db`), so a repository built once keeps working after `closeAll` ends its pool. Tests and the seeder still pass a database directly.
- **`PostgresDevWorkerRelease`**: ends the pools in a `netlify dev` worker thread; `AppRuntime.invocationOptions.afterInvocation` now runs the Mongo release (unchanged) and then this one. Each is a no-op when its store has nothing cached.
- **Logs:** `PostgresCredentialStripper` (`postgres(ql)://user[:pass]@` removed, host kept) runs after the Mongo stripper in PinoLogger's error serializer; `postgresUrl`, `databaseUrl` and `url` added to `REDACTED_KEYS`. The connection manager logs only `maxConnections`, never the URL.
- **`npm run dev:local:postgres`** (`scripts/start-dev-with-postgres.ts`): NetlifyDB in-memory → Drizzle migrator on `drizzle/migrations/` → `PostgresSystemPackSeeder` → `netlify dev` with `DATABASE_PROVIDER=postgres`. Same `DEV READY` line and `.netlify/dev-local.log` as `dev:local`. Stopped by `npm run dev:local:stop` (pattern `start-dev-with-postgres` added; NetlifyDB runs inside the script so it stops with it). `test:bdd:postgres` is documented as `npm run test:bdd` against it (script header and api-architecture §7); no alias added.
- **NetlifyDB single session — what I chose:** pool size 1 per invocation is not enough, because `netlify dev` runs each invocation in its own worker with its own pool, so concurrent requests would open concurrent connections onto the one PGlite session (`@netlify/database-dev` pipes every socket into the same `execProtocolRaw`). The script puts a TCP **relay** in front of NetlifyDB that admits one client connection at a time and queues the rest (unread) until it closes; `DATABASE_URL` points at the relay. With 1 connection per invocation, ended after it (1 s idle timeout as a safety net), that serialises requests. BDD itself is sequential, so it did not depend on this; it matters for the web app's parallel requests.
- **netlify.toml:** unchanged. `netlify dev` bundled `pg` and `drizzle-orm` without errors; whether the deployed bundle needs `pg` in `external_node_modules` is ticket 08's (driver may change).
- MongoDB: no Mongo adapter, schema, `start-dev-with-mongodb.ts`, `dev:local`, `test:bdd:mongodb` or Mongo registration changed.

**Red → green cycles (in order).**
1. `tests/app-runtime-postgres-wiring.test.ts`: `postgres` → "expected MongoCurriculumPackRepository{} to be an instance of PostgresCurriculumPackRepository" (+ 2 timeouts on the store cases); green with `#buildRepositories`. The `mongo` case passed at once (characterises unchanged behaviour).
2. "keeps working after the connections are released": red with the source resolved once in the constructor ("Cannot use a pool after calling end on the pool"); green with the per-call getter.
3. `tests/adapters/postgres-dev-worker-release.test.ts`: red (module missing); green. Bite check: release body emptied → "expected NodePgDatabase not to be NodePgDatabase". Reverted.
4. Log tests in `tests/adapters/pino-logger-redaction.test.ts` (runtime config with a Postgres URL logged nested and top-level; error message; stripper cases): 7 red with a pass-through stripper (password found in output); green with the stripper + redact keys.

**BDD on `dev:local:postgres`** (one feature per run, `LOG_LEVEL=silent`): assessment-journey 8/8 scenarios (106 steps), classroom-session-journey 29/29 (408), solo-session-journey 9/9 (93), survey-journey 7/7 (78), teacher-account-journey 16/16 (199). Afterwards the Postgres held 54 accounts, 55 sessions, 5 pack versions, and no mongod was running. **MongoDB `dev:local`**: classroom-session-journey 29/29, teacher-account-journey 16/16. Both servers stopped with `npm run dev:local:stop` (port 8888 free).

**Checks.** typecheck clean; vitest `--no-file-parallelism` 132 files passed, 1 skipped / 1808 tests passed, 11 skipped; lint 29 (baseline); lint:boundaries 6 (baseline).
