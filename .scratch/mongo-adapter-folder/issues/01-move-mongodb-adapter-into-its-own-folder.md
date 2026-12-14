# 01: Move the MongoDB outbound adapter into its own folder

**What to build:** The MongoDB store's twelve outbound files live in `src/adapters/outbound/mongo/`, beside `src/adapters/outbound/postgres/`, with names unchanged and behaviour identical. The boundary rules keep each store's packages inside its own folder. The living docs name the new folder.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] The 9 `mongo-*` files and the 3 mongoose `*.schema.ts` files are moved with `git mv` to `src/adapters/outbound/mongo/`; no MongoDB-specific file stays in `src/adapters/outbound/`.
- [x] Store-neutral files (`pack-version-order`, `pino-logger`, `env-yaml-config-loader`, in-memory repositories, …) stay where they are.
- [x] Every import in `src/`, `scripts/` and `tests/` follows; no shim at the old paths.
- [x] dependency-cruiser: mongodb/mongoose and the client singleton only from `outbound/mongo/`; Drizzle/pg/Netlify Database only from `outbound/postgres/`. Each rule shown to fail on a probe import from outside its folder, then the probe reverted.
- [x] `docs/agents/api-architecture.md`, ADR-0010 (and `RESOURCES.md` if it lists paths) name the new folder; historical wiki and `.scratch/` documents untouched.
- [x] typecheck clean; vitest `--no-file-parallelism` same counts as before (1808 passed, 11 skipped); lint 29; lint:boundaries 6.
- [x] BDD: one feature on `dev:local` (MongoDB) and one on `dev:local:postgres` pass.

## Comments

**Built (2026-12-13).**
- `git mv` of 12 files to `src/adapters/outbound/mongo/`: `mongo-client-singleton`, `mongo-credential-stripper`, `mongo-dev-worker-release`, the three `mongo-*-repository` classes and their `.types`, and the mongoose schemas `curriculum-pack.schema`, `game-session.schema`, `instructor-account.schema`. Names unchanged. Inside them, `../../` became `../../../`, and the store-neutral `pack-version-order` is imported from `../`.
- Callers updated: `src/app-runtime.ts`, `pino-logger.ts` and `env-yaml-config-loader.ts` (both stay: they serve both stores), `scripts/` (`mcp-stdio`, `seed-curriculum-packs`, `start-dev-with-mongodb`) and 8 test files. No shim at the old paths.
- dependency-cruiser: `mongodb-isolated-to-outbound-adapters` → `mongodb-isolated-to-mongo-adapter` (from anywhere except `outbound/mongo/`); `postgres-isolated-to-outbound-adapters` → `postgres-isolated-to-postgres-adapter` (from anywhere except `outbound/postgres/`). The package patterns are unchanged. Proved with three probe files (mongoose + drizzle in `outbound/`, mongoose in `postgres/`, drizzle in `mongo/`): 4 new violations (10), then removed (6).
- Docs: `docs/agents/api-architecture.md` (folder layout line, both rule names, the stripper path), ADR-0010 (the rule names), `RESOURCES.md` (the singleton path). `wiki/` and older `.scratch/` documents left as written.
- **Found on the way (separate commit `0706f2f`):** 9 MCP tests failed on this branch, on `feat/postgres-adapter` and on `main` alike. The MCP test harness signs Account Tokens at a FakeClock fixed to 2026-12-11T10:00Z, but `HmacAccountTokenAdapter` verified expiry on the wall clock, so the tokens expired that evening. The harness now passes its clock to the adapter.

**Checks.** typecheck clean; vitest `--no-file-parallelism` 132 files passed, 1 skipped / 1808 passed, 11 skipped (same as before the move); lint 29 (baseline; the move's one import-order error fixed); lint:boundaries 6 (baseline). BDD classroom-session-journey: 29/29 on `dev:local` (MongoDB) and 29/29 on `dev:local:postgres`. Both servers stopped with `npm run dev:local:stop`.
