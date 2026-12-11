# 07: Wire Postgres into the app, add dev:local:postgres, run BDD on Postgres

**What to build:** A developer can run the whole app on Postgres locally, and every BDD feature passes on it.
- With `DATABASE_PROVIDER=postgres` the runtime builds the three Postgres repositories (and no MongoDB connection); with `mongo` (default) nothing changes.
- A Postgres connection manager caches one Drizzle instance and pool per URL and is released after each invocation under `netlify dev` (like the MongoDB worker release). The local driver connects to the URL given; the deployed driver choice is ticket 08.
- A Postgres credential stripper beside the MongoDB one, and the Postgres URL in the logger's redact keys: no password in any log.
- `npm run dev:local:postgres`: starts the in-memory Postgres, applies migrations, adds the System Pack, runs `netlify dev` with `DATABASE_PROVIDER=postgres`; stopped by the existing stop command. `test:bdd:postgres` is documented as `test:bdd` against it.

**Blocked by:** 03, 04, 05

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Runtime test: `postgres` builds the Postgres repositories; `mongo` builds the MongoDB ones (unchanged).
- [ ] Log test: a Postgres URL with a password never appears in logged config.
- [ ] Every BDD feature passes on `dev:local:postgres`, one feature per run, sequentially.
- [ ] `dev:local` (MongoDB) and the MongoDB BDD run are unchanged; a sample of features re-run on it still pass.
- [ ] Servers stopped with the project's stop command (never `pkill`).
- [ ] typecheck, vitest, lint (29), lint:boundaries (6): no worse.
