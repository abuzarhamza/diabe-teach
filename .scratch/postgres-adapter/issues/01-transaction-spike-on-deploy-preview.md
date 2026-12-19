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
