# 01: Split application ports into inbound/ and outbound/

**What to build:** `src/application/ports/` has `inbound/` (22 use-case ports the HTTP routes and MCP tools call) and `outbound/` (8 ports plus `persistence/` with the 3 repository ports), mirroring the adapters. Names and behaviour unchanged; two boundary rules keep the direction inbound → outbound.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] 33 port files moved with `git mv` into `inbound/`, `outbound/` and `outbound/persistence/` exactly as the spec lists; nothing left at `src/application/ports/*.port.ts`.
- [x] Every import in `src/`, `netlify/`, `tests/` and `scripts/` follows; no shim.
- [x] dependency-cruiser: outbound adapters may not import `ports/inbound/`; outbound ports may not import `ports/inbound/`. Each proved with a probe import, then removed.
- [x] `docs/agents/api-architecture.md` names the new folders (tree, contract-file rule, outbound-port list, "add a route" recipe).
- [x] typecheck clean; vitest same counts as before (1808 passed, 11 skipped); lint 27 (29 baseline; the pre-commit eslint --fix cleared 2 old errors in a touched file); lint:boundaries 6.
- [x] BDD: one feature on `dev:local` (MongoDB) and one on `dev:local:postgres` pass.

## Comments

**Built (2026-12-13).**
- 33 port files moved with `git mv`: 22 to `ports/inbound/`, 8 to `ports/outbound/`, 3 repositories to `ports/outbound/persistence/`. Names unchanged, no shim.
- Imports rewritten by a script that resolves every relative specifier against the file's old location and recomputes it from the new one (127 files across `src/`, `netlify/`, `tests/`, `scripts/`). Then `eslint --fix` on the touched files to restore import order.
- dependency-cruiser: `outbound-adapters-never-import-inbound-ports` and `outbound-ports-never-import-inbound-ports`. Both had 0 violations; proved with two probe files (8 violations), then removed (6).
- `docs/agents/api-architecture.md`: the tree, the contract-file rule, a new boundary line, the outbound-port list, the "add a route" recipe and the `LoggerPort` path.
- `in-memory-curriculum-pack-repository.ts` had to change for its import path, and `eslint --fix` (also run by the pre-commit hook on staged files) reformatted two spread arrays there, clearing 2 old lint errors: lint 29 → 27.

**Checks.** typecheck clean; vitest `--no-file-parallelism` 132 files passed, 1 skipped / 1808 passed, 11 skipped (one run had a timing flake in the untouched `tests/claudpoc-shared-mock.test.ts`: it passed alone, 39/39, and the full rerun was green); lint 27; lint:boundaries 6. BDD teacher-account-journey: 16/16 on `dev:local` (MongoDB) and 16/16 on `dev:local:postgres`.
