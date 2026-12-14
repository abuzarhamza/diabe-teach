# MongoDB outbound adapters in their own folder, like Postgres

**Status:** ready-for-agent

Follows PR #21 (`.scratch/postgres-adapter/`, ADR-0010). Stacked on `feat/postgres-adapter`.

## Problem Statement

Since PR #21 the outbound adapter layer holds two stores. The Postgres adapter lives in its own folder (`src/adapters/outbound/postgres/`), but the MongoDB adapter's twelve files (the three `mongo-*-repository` classes and their types, the client singleton, the credential stripper, the dev worker release, and the three mongoose schemas) are still mixed in with store-neutral adapters (the clock, the token adapters, the logger, the YAML config loader, the in-memory repositories). A contributor cannot see at a glance which files belong to which store, and the boundary rules only say "inside the outbound layer", not "inside this store's folder".

## Solution

Move every MongoDB-specific outbound file into `src/adapters/outbound/mongo/`, mirroring `src/adapters/outbound/postgres/`. File names and class names stay the same; only their folder changes. Every import, the dependency-cruiser rules and the living docs follow. Behaviour does not change at all: MongoDB stays the default backend (ADR-0010), and nothing is removed.

## User Stories

1. As a contributor, I want all MongoDB adapter files in one `mongo/` folder, so that I can find the MongoDB store's code at a glance.
2. As a contributor, I want the `mongo/` and `postgres/` folders to sit side by side, so that the two stores read as equals.
3. As a contributor, I want the store-neutral adapters (clock, tokens, logger, config loader, in-memory repositories, id and seed generators) to stay where they are, so that only store code moves.
4. As a maintainer, I want mongoose and the MongoDB driver importable only from `outbound/mongo/`, so that MongoDB code cannot spread back into the rest of the layer.
5. As a maintainer, I want Drizzle, `pg` and the Netlify Database packages importable only from `outbound/postgres/`, so that both stores follow the same rule.
6. As an operator, I want MongoDB deployments to behave exactly as before, so that the move is invisible at runtime.
7. As a developer, I want `dev:local`, `test:bdd:mongodb` and the MongoDB contract registrations to keep working unchanged, so that MongoDB support never regresses.
8. As a developer, I want the architecture guide and ADR-0010 to name the new folder, so that the docs match the code.
9. As a developer, I want file and class names unchanged, so that `git log --follow` and code search keep working.

## Implementation Decisions

- **Files that move** to `src/adapters/outbound/mongo/` (names unchanged): `mongo-client-singleton`, `mongo-credential-stripper`, `mongo-dev-worker-release`, `mongo-curriculum-pack-repository` (+ `.types`), `mongo-game-session-repository` (+ `.types`), `mongo-instructor-account-repository` (+ `.types`), and the mongoose schemas `curriculum-pack.schema`, `game-session.schema`, `instructor-account.schema`.
- **Files that stay:** everything store-neutral, including `pack-version-order` (shared by both stores), `pino-logger` (it imports both stores' credential strippers), `env-yaml-config-loader` (it reads both stores' YAML keys), and the in-memory repositories.
- **Moves use `git mv`**, so history follows each file.
- **Imports** in `src/`, `scripts/` and `tests/` point at the new paths. No re-export shim at the old paths: nothing outside this repo imports them.
- **Boundary rules (dependency-cruiser):** the MongoDB rule becomes "mongodb/mongoose and the client singleton only from `src/adapters/outbound/mongo/`"; the Postgres rule becomes "Drizzle, the Postgres drivers and the Netlify Database packages only from `src/adapters/outbound/postgres/`". Both are proved once with a probe import, then reverted.
- **Docs:** the living docs (`docs/agents/api-architecture.md`, ADR-0010, `RESOURCES.md` if it lists paths) name the new folder. Historical records (`wiki/`, older `.scratch/` specs, issues and research notes) are left as written.

## Testing Decisions

- No behaviour changes, so no new behaviour tests. The existing suites are the seam: they must pass unchanged in content, with only import paths updated.
- **Seams:** the three shared repository contract suites (in-memory, MongoDB, Postgres registrations); the full vitest run; `lint:boundaries` (baseline 6, plus the two tightened rules, each proved to fail on a probe import outside its folder); `typecheck`; `lint` (baseline 29); one BDD feature on `dev:local` (MongoDB) and one on `dev:local:postgres`.
- A good check here shows the same pass counts as before the move (vitest 1808 passed, 11 skipped on `feat/postgres-adapter`).

## Out of Scope

- Renaming any file or class (for example dropping the `mongo-` prefix).
- Moving store-neutral adapters or the in-memory repositories into their own folder.
- Moving the MongoDB test helpers in `tests/integration/support/`.
- Editing historical wiki pages or older `.scratch/` documents.
- Any behaviour change to MongoDB or Postgres.

## Further Notes

- Requested by the user on 2026-12-13: "outbound has postgres … move the mongodb like that too".
- One ticket: a folder move cannot land green in halves (imports break until every caller follows), and its blast radius is about 20 files.
