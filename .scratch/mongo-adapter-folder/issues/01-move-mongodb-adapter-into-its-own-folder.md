# 01: Move the MongoDB outbound adapter into its own folder

**What to build:** The MongoDB store's twelve outbound files live in `src/adapters/outbound/mongo/`, beside `src/adapters/outbound/postgres/`, with names unchanged and behaviour identical. The boundary rules keep each store's packages inside its own folder. The living docs name the new folder.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] The 9 `mongo-*` files and the 3 mongoose `*.schema.ts` files are moved with `git mv` to `src/adapters/outbound/mongo/`; no MongoDB-specific file stays in `src/adapters/outbound/`.
- [ ] Store-neutral files (`pack-version-order`, `pino-logger`, `env-yaml-config-loader`, in-memory repositories, …) stay where they are.
- [ ] Every import in `src/`, `scripts/` and `tests/` follows; no shim at the old paths.
- [ ] dependency-cruiser: mongodb/mongoose and the client singleton only from `outbound/mongo/`; Drizzle/pg/Netlify Database only from `outbound/postgres/`. Each rule shown to fail on a probe import from outside its folder, then the probe reverted.
- [ ] `docs/agents/api-architecture.md`, ADR-0010 (and `RESOURCES.md` if it lists paths) name the new folder; historical wiki and `.scratch/` documents untouched.
- [ ] typecheck clean; vitest `--no-file-parallelism` same counts as before (1808 passed, 11 skipped); lint 29; lint:boundaries 6.
- [ ] BDD: one feature on `dev:local` (MongoDB) and one on `dev:local:postgres` pass.
