# 02: Groundwork: Drizzle, migrations, the test Postgres and the provider switch

**What to build:** Everything the Postgres adapters stand on, with MongoDB still the only backend the app builds.
- Drizzle ORM and drizzle-kit added at one exact pinned version (the v1 release-candidate line Netlify's docs use); an empty Drizzle schema in the outbound adapter layer and the first generated, committed migration. Migration files live outside Netlify's managed migrations folder (Q7).
- A Postgres test-server helper beside the MongoDB one: starts Netlify's in-memory Postgres (`@netlify/database-dev`, dev dependency), applies the migrations, empties the tables between tests, stops cleanly. Adapters are written against Drizzle's generic Postgres database type so tests can use the local wire-protocol connection and production can use the driver ticket 01 picks.
- A dependency-cruiser rule: Drizzle, the Postgres driver packages and Netlify Database packages may be imported only in the outbound adapter layer.
- The runtime's environment loader reads `DATABASE_PROVIDER` (`mongo` default | `postgres`), an equivalent YAML dev-config key, and the Postgres URL (`DATABASE_URL`, falling back to `NETLIFY_DB_URL`). Unknown provider → startup error; `postgres` without a URL → startup error naming the variables. With `mongo` nothing about MongoDB config changes. The app keeps building the MongoDB repositories regardless (wiring is ticket 07).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Config tests: default `mongo`; `postgres` + `DATABASE_URL`; `DATABASE_URL` preferred over `NETLIFY_DB_URL`; `postgres` without a URL → error naming the variables; unknown provider → error; MongoDB settings unchanged.
- [ ] A smoke test starts the test Postgres, applies the migrations and runs a query through Drizzle.
- [ ] `lint:boundaries` passes with the new rule (baseline 6) and fails if a Drizzle import is placed outside the outbound adapter layer (proved once, then reverted).
- [ ] Versions pinned exactly (no `^`/`~`).
- [ ] All MongoDB tests, `dev:local` and `test:bdd:mongodb` unchanged.
- [ ] typecheck, vitest (`--no-file-parallelism`), lint (29), lint:boundaries: no worse.
