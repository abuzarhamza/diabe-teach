# 08: Deploy path for Postgres

**What to build:** A Netlify deployment can choose Postgres and works end to end.
- The deployed connection uses the driver ticket 01 chose.
- The build applies migrations with drizzle-kit only when `DATABASE_PROVIDER=postgres`; MongoDB deployments run no migration and provision no database (Q7).
- Bundling settings (`external_node_modules`) cover the Postgres packages if needed.
- Deploy previews get no copy of production learner data: Production uses the Neon `main` branch, Deploy Previews and Branch deploys use the Neon `qa` branch (Q11).
- A preview deployed with `postgres` starts, adds the System Pack, and passes a Bruno smoke run.

**Blocked by:** 01, 07

**Status:** ready-for-human (deploys a preview and may change Netlify site settings: confirm with the user first)

**Spec:** `../spec.md`

**Update 2026-12-18:** the production database is the Neon `main` branch (pooled URL in `DATABASE_URL`); migrations use the unpooled URL when `DATABASE_URL_UNPOOLED` is set, like `npm run db:migrate`.

- [ ] The user has approved the deploy and any Netlify setting change.
- [ ] A test proves the build's migration step is skipped for `mongo` and runs for `postgres`.
- [ ] A Postgres preview passes the Bruno smoke run; Comments record the URL-free evidence (status codes, timings, the first-request-after-sleep latency).
- [ ] Preview data isolation is confirmed and written down.
- [ ] A MongoDB deployment's build is unchanged.
