# 01: Test transactions on a Netlify deploy preview

**What to build:** Evidence of which Postgres driver can run an interactive transaction (begin, several statements, rollback on failure) inside a deployed Netlify Function, before any deployed wiring relies on it. A throwaway route on a deploy preview runs a two-insert transaction followed by a forced rollback, once through Drizzle on node-postgres (`pg`, today's driver) over the Neon pooled URL and once through Drizzle on Neon's WebSocket pool (`neon-serverless`, `@neondatabase/serverless`). The preview's `DATABASE_URL` is the Neon `qa` branch, never `main`. For each it records: did the rollback leave no rows, latency for cold and warm calls, and whether a module-level pool is reused across invocations. The result goes into this ticket's Comments; the spike route and any test tables are then removed.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human (deploys a preview: confirm with the user before running it)

**Spec:** `../spec.md` (Q13; research §3.3)

**Update 2026-12-18:** production runs on the Neon project's `main` branch, not Netlify Database (the account's plan has no Netlify Database). Previews use the Neon `qa` branch. The Netlify Database adapter is no longer a candidate.

- [ ] The user has approved deploying the preview.
- [ ] The Netlify site exists and its Deploy Previews context has `DATABASE_PROVIDER=postgres` and `DATABASE_URL` = Neon `qa` pooled URL (set by the user).
- [ ] Both drivers are tried on a deployed preview (not `netlify dev`).
- [ ] Comments record per driver: rollback worked yes/no, cold/warm latency, pool reuse, any bundling (`external_node_modules`) change needed.
- [ ] A driver is chosen for ticket 08, with the evidence; keep `pg` unless it fails a rollback or pool reuse is unsafe; `neon-serverless` is the fallback.
- [ ] The spike route, its tables and any preview-only config are removed; nothing from it is merged.

## Comments

### 2026-12-18: local run against Neon `dev` (not yet on a deploy preview)

Script: Drizzle 1.0.0-rc.6 over each driver, pooled Neon URL (`eu-central-1`), run from the user's machine in Texas, `max: 1` pool. A temp table was made and dropped.

| Measure | `pg` (node-postgres 8.23) | `neon-serverless` (1.2.2, WebSocket `Pool`) |
| --- | --- | --- |
| Rollback left no rows | Yes (2 rows seen inside the tx, 0 after) | Yes (2 inside, 0 after) |
| First query on a new pool | 1985 ms (includes compute wake), 1005 ms on reopen | 654 ms, 596 ms on reopen |
| Warm `select 1` | 129–143 ms | 141–153 ms |
| Committed 4-statement tx, warm | 810–815 ms | 853–864 ms |

Findings:
- Both drivers run interactive transactions and roll back correctly through Drizzle.
- Warm cost is one network round trip per statement (~135 ms here). A 4-statement transaction is ~6 round trips (BEGIN, 4 statements, COMMIT).
- `neon-serverless` opens a connection ~400 ms faster (fewer handshakes). Warm, the two are the same.
- **Region dominates.** Netlify Functions default to `cmh` (US East, Ohio); choosing `fra` needs a Pro plan. Neon `shy-boat-38675264` is in `eu-central-1` (Frankfurt). Ohio to Frankfurt is ~100 ms per round trip, so a session save would cost ~0.6 s in database waits alone.
- `pg` warns that `sslmode=require` will mean weaker checks in pg 9; use `sslmode=verify-full` in production URLs.

Recommendation (pending the deployed check):
- Put the production database in the same region as the functions: a Neon project in AWS `us-east-2` (Ohio), or Netlify Pro with region `fra`. A Neon project's region cannot be changed after creation.
- Keep `pg` (no code change; tests and BDD already prove it). Switch to `neon-serverless` in `PostgresConnectionManager.#open` only if the deployed preview shows cold starts are a problem.

Still to do on a deploy preview (needs the user's approval and a Netlify site): cold/warm latency from Lambda, module-level pool reuse across invocations, and bundling (`external_node_modules`).
