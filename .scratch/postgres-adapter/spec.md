# PostgreSQL (Netlify Database) beside MongoDB, through Drizzle ORM, with a column schema

**Status:** ready-for-agent

Research: `.scratch/research/postgres-relational-schema-migration.md` (as of `eb8eb01`). Decided with the user on 2026-12-11 (grilling Q1–Q13). **MongoDB is not removed: it stays the default backend, and every MongoDB adapter, test and script keeps working unchanged.**

## Problem Statement

The API can only store its data in MongoDB. Anyone deploying diabe-teach has to run a MongoDB cluster (Atlas or self-hosted), even when the site is on Netlify, which now offers a managed PostgreSQL database (Netlify Database, built on Neon) beside the functions. There is no way to pick a SQL database, and the data has no relational shape that SQL tools, reports or analysts could query: Game Sessions, Curriculum Packs and Instructor Accounts are stored only as MongoDB documents.

## Solution

Add a second, interchangeable storage backend: PostgreSQL, accessed through the Drizzle ORM, with a plain relational schema (real tables and columns, no JSONB). Each deployment uses exactly one backend, chosen by configuration: `DATABASE_PROVIDER=mongo` (the default, today's behaviour) or `DATABASE_PROVIDER=postgres`. All three repositories (Game Sessions, Curriculum Packs, Instructor Accounts) get a Postgres adapter behind the existing ports, so the domain, the use cases, the HTTP routes and the web app are unchanged. A Postgres deployment needs no MongoDB at all; a MongoDB deployment needs no Postgres and gets no database provisioned.

Locally, `npm run dev:local` keeps starting MongoDB; a new `npm run dev:local:postgres` starts an in-memory Postgres instead, and the same BDD features run against either.

## User Stories

1. As an operator, I want to choose PostgreSQL or MongoDB per deployment with one setting, so that I can use the database my hosting offers.
2. As an operator who sets nothing, I want MongoDB to stay the backend, so that existing deployments keep working after this change.
3. As an operator, I want a Postgres deployment to need no MongoDB connection string, so that I don't run two databases.
4. As an operator, I want a MongoDB deployment to need no Postgres, and get no Netlify database provisioned or billed, so that choosing MongoDB stays free of Postgres costs.
5. As an operator, I want a clear startup error naming the missing setting when Postgres is chosen without a connection string, so that a misconfiguration fails fast instead of on the first request.
6. As an operator, I want an unknown `DATABASE_PROVIDER` value refused at startup, so that a typo doesn't silently fall back to MongoDB.
7. As an operator, I want the Postgres connection string read from `DATABASE_URL`, falling back to Netlify Database's own variable, so that it works with Netlify Database and with any other Postgres.
8. As an operator, I want database passwords never written to logs, so that credentials don't leak (as already done for MongoDB URIs).
9. As an operator, I want the schema created and updated by versioned migration files applied during the build, only when Postgres is chosen, so that schema changes are reviewed and repeatable.
10. As an operator, I want the built-in System Pack (`diabe-teach`) present in a fresh Postgres database without a manual step, so that Solo Practice and Game Setup work on day one.
11. As an operator, I want the System Pack seed to be safe to run on every start, so that restarts never duplicate or overwrite it.
12. As a teacher, I want signing up, signing in, the lockout after failed attempts and my account details to behave the same on Postgres, so that the backend is invisible to me.
13. As a teacher, I want two sign-ups with the same email refused on Postgres exactly as on MongoDB, so that accounts stay unique.
14. As a teacher, I want five concurrent wrong passwords to lock my account exactly once on Postgres, so that the lockout rule holds under load.
15. As a teacher, I want registering, versioning, listing, archiving and unarchiving Curriculum Packs to behave the same on Postgres, so that my pack library works on either backend.
16. As a teacher, I want "the latest version of a pack" chosen by the same version ordering on Postgres, so that games start from the right Pack Version.
17. As a teacher, I want my whole Game Session (setup, timers, participants, boards, Concept Chains, peer votes, Instructor Final Rulings, assessments, surveys, phase history) stored and read back identically on Postgres, so that nothing is lost between requests.
18. As a teacher, I want my session's Room Code unique on Postgres, so that learners always join the right game.
19. As a learner, I want joining, building chains, voting, the Pre-test/Post-test and the survey to work the same on Postgres, so that the game feels the same.
20. As a class of learners acting at the same moment, I want simultaneous saves to the same Game Session to be retried, never lost, on Postgres, so that no chain or vote disappears (the existing optimistic-concurrency rule).
21. As a learner in Solo Practice, I want my game to work on Postgres, so that practising doesn't depend on the backend.
22. As a learner, I want an unknown or malformed session id answered with "not found" on Postgres, as on MongoDB, so that a bad link never shows a server error.
23. As a teacher, I want a typical action (one vote, one chain) to save quickly on Postgres, so that a class of 30 doesn't hit conflict retries because saves are slow.
24. As an analyst, I want the data in plain tables and columns (no JSON blobs), so that I can query sessions, chains and rulings with ordinary SQL.
25. As an analyst, I want ordered lists (participants, chains, steps, examples) to keep their order in a position column, so that queries can reproduce what the learners saw.
26. As an analyst, I want "no assessment" or "no survey" told apart from an empty one, so that reports don't misread absent data.
27. As a developer, I want the three Postgres repositories to pass the same shared contract test suites as the in-memory and MongoDB repositories, so that the backends cannot drift apart.
28. As a developer, I want the MongoDB contract suites, the MongoDB dev server and the MongoDB BDD run kept exactly as they are, so that MongoDB support never regresses.
29. As a developer, I want `npm run dev:local:postgres` to start the app on an in-memory Postgres with the migrations applied and the System Pack seeded, so that I can run the app and the BDD features on Postgres without Docker or the cloud.
30. As a developer, I want the BDD features to run unchanged against either dev server, one feature at a time, so that end-to-end behaviour is proven on both backends.
31. As a developer, I want the tests that depend on concurrent writes also run against a real Postgres server (Docker), opted in by an environment flag, so that row locking is proven on real Postgres and not only on the in-memory one.
32. As a developer, I want Drizzle, the Postgres driver and Netlify Database packages usable only inside the outbound adapter layer, so that the hexagonal boundaries hold (`lint:boundaries`).
33. As a developer, I want the ORM version pinned exactly, so that a breaking release-candidate change cannot slip in.
34. As a developer, I want every new repository port method to require an implementation in all three adapters, covered by the contract suite, so that the rule is written down and enforced.
35. As a developer, I want a schema change to be a reviewed migration file generated from the Drizzle schema, so that the database and the code never disagree.
36. As a developer, I want the multi-table save to run in one database transaction whose first statement is the version-guarded update, so that a stale save changes nothing and raises the existing conflict error.
37. As a developer, I want the transaction approach proven on a real Netlify deploy preview before the adapters are built on it, so that we don't discover in production that the driver can't run interactive transactions.
38. As a maintainer, I want an ADR recording why Postgres sits beside MongoDB, the column schema and the provider switch, so that future contributors understand the choice.
39. As a maintainer, I want the architecture guide and environment docs to list the new settings and scripts, so that setting up either backend is documented.
40. As an operator, I want deploy previews not to receive copies of production learner data, so that trial participants' answers stay in production.

## Implementation Decisions

- **One backend per deployment (Q1).** A provider switch, `DATABASE_PROVIDER` = `mongo` | `postgres`, defaulting to `mongo`, is read by the runtime's environment loader (with an equivalent key in the YAML dev config). Only the construction of the three repositories differs; every other dependency is shared. Unknown values and `postgres` without a URL are startup errors. Nothing is ever written to both databases.
- **MongoDB is kept (user's rule).** The MongoDB adapters, the mongoose schemas, the MongoDB dev script, `test:bdd:mongodb`, the MongoDB contract registrations and ADR-0003's `concept_chain` naming for MongoDB stay as they are. MongoDB remains the default; Postgres is a permanent option beside it, not its replacement (Q6).
- **ORM: Drizzle (Q2).** Pinned to one exact v1 release-candidate version (the line Netlify's docs use). The schema is defined once in TypeScript inside the outbound adapter layer; migrations are SQL files generated from it with drizzle-kit and committed.
- **All three repositories (Q3).** New Postgres adapters for the Game Session, Curriculum Pack and Instructor Account repository ports. The ports themselves do not change. Each adapter maps the aggregate's existing serialisation (session snapshot, pack properties, account properties) to rows and back; the domain does not change.
- **Column schema, no JSONB (Q4, user's choice).** About 22 tables with `snake_case` names and `text` ids (not `uuid`, so a malformed id is "not found", not a 500), `timestamptz` timestamps, Postgres enums for the domain's closed unions, and a `position` column wherever list order is observable:
  - Instructor Accounts: 1 table; email unique; lockout fields as columns.
  - Curriculum Packs: one row per Pack Version (pack id + version unique; archive and System Pack flags as columns) plus child tables for its content (semantic domains, keyword cards, rubric, calibration examples, assessment questions, survey items, and so on — the research note's §2.3 lists them).
  - Game Sessions: a header row (Room Code unique; mode, phase, timers, owner, pack id/version, `version` for optimistic concurrency) plus child tables (participants, board cells keyed by row/column, Concept Chains, chain steps, peer votes, Instructor Final Rulings/verdicts, Assessment Attempts and answers, survey responses and ratings, phase history — §2.4).
  - Fixed 4-option questions use 4 columns; an "I don't know" answer is a null selected index; `has_*` flags keep "absent" apart from "empty".
  - Short ordered lists of plain strings (card aliases, a chain's keyword ids, step rationales, related keyword ids) are `text[]` columns (Q8).
- **Foreign keys only inside an aggregate (Q9).** Child rows reference their parent with cascade delete. There are no foreign keys between Game Sessions, Pack Versions and Instructor Accounts; aggregates reference each other by id (ADR-0002).
- **Optimistic concurrency.** A session save is one interactive transaction whose first statement updates the header `WHERE id = … AND version = expected`, bumping the version. No row updated → the existing concurrent-update conflict error, which the existing update retrier already handles. Creating a session with a taken Room Code or id maps to the existing duplicate errors; a duplicate email maps to the existing email-taken error.
- **Saves write what changed.** The first session adapter rewrites a session's child rows inside the transaction; a follow-up ticket switches to writing only the rows that changed since load (most actions add 1–3 rows), with the full rewrite kept as a fallback. Failed sign-in counting is a single atomic update.
- **Driver and transactions (Q13).** A throwaway spike on a Netlify deploy preview comes first: it runs a two-insert transaction with a forced rollback through (a) Drizzle's Netlify Database adapter and (b) Drizzle on Neon's WebSocket pool, and records whether the rollback happened, the latency and pool reuse. The adapters use whichever proves interactive transactions in a deployed function; (b) is the documented fallback. The spike is deleted afterwards. Deploying the preview is outward-facing and is confirmed with the user first.
- **Connection management.** A Postgres connection manager caches one ORM instance and pool per URL (like the MongoDB one) and is released after each invocation under `netlify dev`, like the MongoDB worker release.
- **Connection string.** Read `DATABASE_URL`, falling back to Netlify Database's `NETLIFY_DB_URL`.
- **Migrations run by our build step (Q7).** Migration files live outside Netlify's managed migrations folder and are applied by drizzle-kit during the build only when `DATABASE_PROVIDER=postgres`, so MongoDB deployments provision nothing. Switching to Netlify-managed migrations is left for when Postgres becomes the main backend.
- **System Pack seed (Q10).** On first use, the Postgres pack repository (or a startup step) inserts the System Pack from the existing TypeScript definition if it is missing; it is idempotent and never overwrites an existing version.
- **Plan limits and previews (Q11).** Netlify Database's free-plan limits (5 GB, 48 compute units, 5-minute sleep) are accepted for the trial. Deploy-preview database copies of production are turned off (or previews run on MongoDB), so production learner data never reaches previews.
- **Database naming (Q12).** ADR-0003's `concept_chain` name stays for MongoDB; for Postgres the database is whatever the provider gives. ADR-0010 records this.
- **Logging and boundaries.** A Postgres credential stripper beside the MongoDB one, and the URL added to the logger's redact keys. A dependency-cruiser rule allows Drizzle, the Postgres driver and the Netlify Database packages only in the outbound adapter layer. Bundling externals are checked on the preview.
- **No data migration (Q5).** There is no production data to move; no copy script is built.
- **Docs.** ADR-0010 "PostgreSQL adapter beside MongoDB" (switch, column schema, no cross-aggregate FKs, migrations by build step, naming). The architecture guide states that every new repository port method needs all three adapters and the contract suite.

## Testing Decisions

- A good test drives external behaviour only: a repository through its port (save, load, find, conflict), an HTTP journey through BDD, or the config loader's result. No assertions on SQL text, table internals or ORM calls.
- **Seam 1 — the shared repository contract suites** (prior art: the game-session, curriculum-pack and instructor-account contract suites that already run against in-memory and MongoDB). Each gains a third registration for Postgres, backed by a new Postgres test-server helper (prior art: the MongoDB test-server helper) that starts Netlify's in-memory Postgres (`@netlify/database-dev`), applies the migrations and truncates between tests. The "every field of a fully populated session" round-trip, the stale-save conflict and the duplicate Room Code / email cases must pass unchanged. The concurrency-sensitive cases (five concurrent failed sign-ins → one lock; the session save stampede in the chaos test) also run against a real Postgres in Docker when an environment flag is set.
- **Seam 2 — BDD on `dev:local:postgres`.** The new script (sibling of the MongoDB dev script) starts the in-memory Postgres, applies migrations, seeds the System Pack and runs `netlify dev` with `DATABASE_PROVIDER=postgres`. Every existing BDD feature runs unchanged against it, one feature per run, sequentially. The MongoDB BDD run stays as is.
- **Seam 3 — the provider switch.** Config tests for the runtime's environment loader: default is `mongo`; `postgres` with a URL; `postgres` without a URL → a startup error naming the variable; an unknown provider → an error; `DATABASE_URL` preferred over `NETLIFY_DB_URL`; credentials stripped from logged config.
- **New-adapter-specific tests** (still through the port): a session save after a single vote writes only that change (diff-save ticket); the System Pack seed is idempotent; a malformed id is "not found".
- **Checks**, one at a time: typecheck, vitest (`--no-file-parallelism`), lint (baseline 29), lint:boundaries (baseline 6, plus the new rule passing), the contract suites, and BDD per feature on both dev servers.

## Out of Scope

- Removing, deprecating or changing MongoDB support in any way.
- Writing to both databases at once, or splitting data between them.
- Copying existing MongoDB data into Postgres (no production data exists; a copy script can be added later through the two adapters).
- JSONB or document-style storage in Postgres.
- Foreign keys between Game Sessions, Pack Versions and Instructor Accounts.
- Netlify-managed migrations and making Postgres the default backend.
- Reporting/analytics queries or dashboards on top of the new tables.
- Running the suites against a Neon branch in CI.
- Any change to the domain, the ports, the HTTP contract (`openapi.yaml`) or the web app.

## Further Notes

- Grilling decisions (2026-12-11): Q1 one backend per deployment; Q2 Drizzle; Q3 all three repositories; Q4 plain columns (no JSONB); Q5 no data to move; Q6 Postgres permanent beside MongoDB, MongoDB default; Q7 our own migration step; Q8 `text[]` for plain string lists; Q9 no cross-aggregate FKs; Q10 idempotent System Pack seed from code; Q11 accept free-plan limits, no production data in previews; Q12 `concept_chain` stays MongoDB-only; Q13 transaction spike on a deploy preview first.
- Netlify Database changed in 2026: the legacy beta (`@netlify/neon`, `NETLIFY_DATABASE_URL`) no longer creates databases; the GA product uses `@netlify/database` and `NETLIFY_DB_URL` (research §3.1).
- Risks carried from the research: interactive transactions in deployed functions (the spike); Drizzle v1 still in release candidates (pin it); the in-memory Postgres is single-process (hence the Docker run); the free-plan database sleeps after 5 minutes, so the first request after idle is slow; three adapters to keep in sync; every new snapshot field now needs a migration.
- Suggested ticket order (for to-tickets): P0 spike → foundation and switch → accounts → packs → sessions (full rewrite) → sessions (diff save) → wiring → `dev:local:postgres` + BDD → deploy path → docs/ADR-0010.
