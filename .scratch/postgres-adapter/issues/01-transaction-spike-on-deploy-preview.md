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

### 2026-12-18: production check on https://conceptchainedu.netlify.app (Neon `us-east-2`, `pg`)

The live site runs on `pg` against the new Neon project in AWS `us-east-2` (same region as Netlify `cmh`). A full Solo Practice game was played in Chrome (create, phase changes, two chain submits, an adjudication, standings, end, analytics), with no failed request and no console error.

| Measure | Result |
| --- | --- |
| First call to a route (cold function start) | ~2.6–2.9 s (`POST /sessions` 2716 ms, `/phase` 2814 ms, pack version 2859 ms, `/rounds/1/chains` 2734 ms) |
| Later calls to a warm route | 110–250 ms (`GET /sessions/<id>` mostly 110–120 ms; `GET /packs` 235–320 ms) |
| Transactions (phase change, chain submit, adjudicate) | All 200/201; a warm `/phase` took 475 ms |
| Module-level pool reuse | Warm calls at ~110 ms (no new TLS + auth handshake per call) show the pool is reused across invocations of a warm function |
| Bundling | `pg` bundles with esbuild as configured; no `external_node_modules` change needed |

Conclusion: `pg` works in deployed Netlify Functions; keep it. Each route is its own function, so the first click on each kind of step pays a ~2.7 s cold start. Options if that hurts: a scheduled function that pings the hot routes, or try `neon-serverless` (faster connect) and measure. Remaining before closing: the same check on a deploy preview with the Neon `dev` branch.
