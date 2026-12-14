# 01: Test transactions on a Netlify deploy preview

**What to build:** Evidence of which Postgres driver can run an interactive transaction (begin, several statements, rollback on failure) inside a deployed Netlify Function, before any deployed wiring relies on it. A throwaway route on a deploy preview runs a two-insert transaction followed by a forced rollback, once through Drizzle's Netlify Database adapter and once through Drizzle on Neon's WebSocket pool (`neon-serverless`, connection string from Netlify Database). For each it records: did the rollback leave no rows, latency for cold and warm calls, and whether a module-level pool is reused across invocations. The result goes into this ticket's Comments; the spike route and any test tables are then removed.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human (deploys a preview: confirm with the user before running it)

**Spec:** `../spec.md` (Q13; research §3.3)

- [ ] The user has approved deploying the preview.
- [ ] Both drivers are tried on a deployed preview (not `netlify dev`).
- [ ] Comments record per driver: rollback worked yes/no, cold/warm latency, pool reuse, any bundling (`external_node_modules`) change needed.
- [ ] A driver is chosen for ticket 08, with the evidence; `neon-serverless` is the fallback if the Netlify adapter cannot run interactive transactions.
- [ ] The spike route, its tables and any preview-only config are removed; nothing from it is merged.
