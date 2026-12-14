# 01: Split application ports into inbound/ and outbound/

**What to build:** `src/application/ports/` has `inbound/` (22 use-case ports the HTTP routes and MCP tools call) and `outbound/` (8 ports plus `persistence/` with the 3 repository ports), mirroring the adapters. Names and behaviour unchanged; two boundary rules keep the direction inbound → outbound.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] 33 port files moved with `git mv` into `inbound/`, `outbound/` and `outbound/persistence/` exactly as the spec lists; nothing left at `src/application/ports/*.port.ts`.
- [ ] Every import in `src/`, `netlify/`, `tests/` and `scripts/` follows; no shim.
- [ ] dependency-cruiser: outbound adapters may not import `ports/inbound/`; outbound ports may not import `ports/inbound/`. Each proved with a probe import, then removed.
- [ ] `docs/agents/api-architecture.md` names the new folders (tree, contract-file rule, outbound-port list, "add a route" recipe).
- [ ] typecheck clean; vitest same counts as before (1808 passed, 11 skipped); lint 29; lint:boundaries 6.
- [ ] BDD: one feature on `dev:local` (MongoDB) and one on `dev:local:postgres` pass.
