# Application ports split into inbound/ and outbound/

**Status:** ready-for-agent

Follows `.scratch/mongo-adapter-folder/` (PR #22) and `.scratch/postgres-adapter/` (PR #21, ADR-0010). Stacked on `feat/mongo-adapter-folder`.

## Problem Statement

`src/application/ports/` holds two different kinds of port in one flat folder, with file names that look alike. 22 are use-case ports, the contracts the HTTP routes and MCP tools call (for example `create-game-session.port.ts`). 11 are the ports the application needs from outside, which outbound adapters implement (for example `game-session-repository.port.ts`, which now has a MongoDB and a PostgreSQL implementation). A contributor cannot tell from a file name whether a port belongs to the HTTP side or the database/outside side, and nothing stops an outbound adapter from depending on an HTTP-side port.

## Solution

Split the folder to mirror the adapters: `ports/inbound/` for the use-case ports the inbound adapters call, and `ports/outbound/` for the ports outbound adapters implement, with the three repository ports in `ports/outbound/persistence/`. File names, interfaces and behaviour stay the same; only folders and import paths change. Two boundary rules keep the split from drifting.

## User Stories

1. As a contributor, I want use-case ports in `ports/inbound/`, so that I know at a glance which ports the HTTP routes and MCP tools call.
2. As a contributor, I want the ports outbound adapters implement in `ports/outbound/`, so that I know which ports talk to databases and other outside systems.
3. As a contributor, I want the three repository ports in `ports/outbound/persistence/`, so that the ports with a MongoDB and a Postgres implementation are grouped together.
4. As a contributor, I want the port folders to mirror `adapters/inbound/` and `adapters/outbound/`, so that a path on one side points to the other.
5. As a contributor, I want file and interface names unchanged, so that history and code search keep working.
6. As a maintainer, I want a rule that an outbound adapter never imports an inbound port, so that a database adapter cannot depend on an HTTP-side contract.
7. As a maintainer, I want a rule that an outbound port never imports an inbound port, so that the dependency direction stays inbound → outbound.
8. As an operator, I want no behaviour change, so that the move is invisible at runtime on MongoDB and on Postgres.
9. As a developer, I want the architecture guide's tree, contract-file rule, port list and "add a route" recipe to name the new folders, so that new ports land in the right place.

## Implementation Decisions

- **Inbound (`src/application/ports/inbound/`, 22 files):** adjudicate-concept-chain, archive-curriculum-pack, create-game-session, end-game-session, extend-session-phase, get-current-instructor-account, get-curriculum-pack-by-id, get-game-session-state, get-round-standings, get-session-analytics, join-game-session, leave-game-session, list-curriculum-packs, list-round-chains, register-curriculum-pack, sign-in-instructor, sign-up-instructor, submit-assessment, submit-concept-chain, transition-session-phase, unarchive-curriculum-pack, validate-curriculum-pack.
- **Outbound (`src/application/ports/outbound/`, 8 files):** account-token, capability-token, clock, logger, id-generator, password-hasher, board-randomness, write-conflict-backoff.
- **Persistence (`src/application/ports/outbound/persistence/`, 3 files):** game-session-repository, curriculum-pack-repository, instructor-account-repository.
- **Moves use `git mv`**, names unchanged, no shim at the old paths.
- **Dependency direction:** inbound ports keep importing outbound ports (each declares a `…Dependencies` interface listing the repositories, clock, tokens it needs). Outbound ports never import inbound ports (none do today).
- **Boundary rules (dependency-cruiser):** (1) nothing in `src/adapters/outbound/` imports `src/application/ports/inbound/`; (2) nothing in `src/application/ports/outbound/` imports `src/application/ports/inbound/`. Both have 0 violations today; each is proved once with a probe import, then the probe is removed.
- **Docs:** `docs/agents/api-architecture.md` (the tree, the contract-files rule, the outbound-port list, the "add a route" recipe). ADRs and historical wiki/`.scratch` documents are left as written.

## Testing Decisions

- No behaviour changes, so no new behaviour tests; the existing suites are the seam, unchanged except for import paths.
- Checks, one at a time: typecheck; vitest `--no-file-parallelism` with the same counts as before (1808 passed, 11 skipped); lint (29); lint:boundaries (6, plus both new rules proved with probes); one BDD feature on `dev:local` (MongoDB) and on `dev:local:postgres`.

## Out of Scope

- Renaming any port file or interface.
- Moving `…Dependencies` interfaces out of the inbound port files.
- Splitting `application/dtos/` or `application/services/`.
- Any behaviour change.

## Further Notes

- Design agreed with the user on 2026-12-13: `inbound/` + `outbound/` mirroring the adapters, a `persistence/` subfolder for the three repositories, names kept, both boundary rules, stacked on #22.
- One ticket: about 332 import lines in 123 files, all mechanical; a partial move cannot compile.
