# Security upgrades: the MongoDB driver stack and Vitest

**Status:** ready-for-agent

Stacked on `feat/ports-inbound-outbound` (PR #23, on #22, on #21). Decided with the user on 2026-12-13.

## Problem Statement

`npm audit` reports critical advisories in packages the project already used before the Postgres work: `mongoose` 9.11.4 (a `sanitizeFilter` bypass), the `mongodb` driver 6.21.0 (SRV validation can redirect database traffic, among others), and `vitest` 3.0.5 with `@vitest/coverage-v8` and `tinypool` (code injection, path traversal and arbitrary file read when the Vitest UI or API server runs). The MongoDB ones are in the production backend; the Vitest ones are in the test tooling every developer and CI runs.

## Solution

Upgrade in two independent steps, each verified on its own:
1. **MongoDB stack:** `mongoose` 9.11.4 → 9.13.4 (minor), the direct `mongodb` dependency 6.x → the 7.9 line `mongoose` itself uses (major), and the test-only `mongodb-memory-server` 11 → 12 (major).
2. **Vitest:** `vitest` and `@vitest/coverage-v8` 3.0.5 → 5.1.2 (two majors, test-only), with the configuration moved from the removed `workspace` option to `projects`.

MongoDB stays the default backend and keeps behaving exactly as before; Postgres is untouched.

## User Stories

1. As an operator, I want the production MongoDB driver and mongoose free of the known critical advisories, so that a deployment on MongoDB is not exposed to them.
2. As an operator, I want MongoDB deployments to behave exactly as before after the upgrade, so that the change is invisible to teachers and learners.
3. As a developer, I want the test runner free of its critical advisories, so that running the tests or the Vitest UI cannot be used against my machine.
4. As a developer, I want `npm test` to still run both the "api" (node) and "web" (jsdom) projects, so that nothing is silently skipped after the Vitest upgrade.
5. As a developer, I want the same test counts after each step, so that I can see no test was lost or newly skipped.
6. As a developer, I want `dev:local` (in-memory MongoDB) and `test:bdd` to keep working, so that local development is unchanged.
7. As a maintainer, I want each step in its own commit, so that either can be reverted alone.
8. As a reviewer, I want the `npm audit` counts before and after recorded, so that I can see what each step fixed.

## Implementation Decisions

- **Step 1 (MongoDB):** `mongoose` `^9.13.4`; `mongodb` `^7.9.1` (no source file imports `mongodb` directly; the dependency stays because `netlify.toml` lists it in `external_node_modules`, and matching mongoose's line keeps one driver in the bundle); `mongodb-memory-server` `^12.0.0`. Node 24 satisfies the new `>=20.19.0` engines. No source change is expected; any breaking change in driver 7 that the adapter hits is fixed inside `src/adapters/outbound/mongo/` only.
- **Step 2 (Vitest):** `vitest` and `@vitest/coverage-v8` `^5.1.2`. `vitest.config.ts` moves `test.workspace` to `test.projects` (same two projects, same `extends: true` for "api"). The web project's custom jsdom environment and setup are adapted only if Vitest 5 requires it. `@stryker-mutator/vitest-runner` is checked for compatibility; if it does not support Vitest 5, that is recorded, not worked around.
- Each step is one commit. No other dependency is upgraded here (the remaining advisories in Netlify, Bruno, ESLint and `testcontainers` tooling are out of scope).

## Testing Decisions

- Behaviour must not change, so the existing suites are the seam.
- **Step 1:** the MongoDB registrations of the three repository contract suites, the MongoDB adapter tests, the full vitest run (same counts), and all five BDD features on `dev:local` (MongoDB), one at a time.
- **Step 2:** the full vitest run must report the same files and tests (132 files passed, 1 skipped; 1808 passed, 11 skipped) with both projects present; `npm run test:postgres:real` (41/41); `npm run test:coverage` (or the coverage script) still produces a report.
- Both: typecheck, typecheck:web, lint (27), lint:boundaries (6); `npm audit` counts recorded before and after.

## Out of Scope

- Upgrading Netlify CLI/functions, Bruno CLI, ESLint tooling, Stryker or `testcontainers`.
- Any Postgres change.
- Changing test code beyond what an upgrade strictly requires.

## Further Notes

- Found while checking PR #21's Snyk failure (2026-12-13). The Snyk report itself needs a Snyk login; these advisories were already on `main`, so they are fixed separately from #21.
