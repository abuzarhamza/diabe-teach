# 02: Upgrade Vitest to 5

**What to build:** `npm test` runs on Vitest 5.1.2 with the same "api" and "web" projects and the same results, and the Vitest advisories are gone.

**Blocked by:** None (can start immediately; done after 01 to keep one change at a time)

**Status:** done

**Spec:** `../spec.md`

- [x] `vitest` and `@vitest/coverage-v8` ^5.1.2.
- [x] `vitest.config.ts` uses `test.projects` instead of the removed `test.workspace`; both projects run.
- [x] Full vitest: 132 files passed, 1 skipped; 1808 passed, 11 skipped. `npm run test:postgres:real` 41/41. Coverage still reports.
- [x] typecheck, typecheck:web, lint (27), lint:boundaries (6) no worse; `npm audit` before/after recorded; the vitest/tinypool/coverage advisories gone.
- [x] Stryker's vitest runner compatibility recorded.

## Comments

**Built (2026-12-13).**
- `vitest` and `@vitest/coverage-v8` 3.0.5 → **5.1.2** (Vite 8.4.2 under Vitest; the web app's own Vite is unchanged).
- `vitest.config.ts`: `test.workspace` → `test.projects` (removed in Vitest 4), same two projects. Added `benchmark.include: ["tests/**/*.bench.ts"]`: the default `**/*.bench.ts` also picked up an old copy under `.claude/worktrees/mcp-api-server/`, which still uses the Vitest 3 API.
- **Web jsdom environment:** the custom `web/tests/support/jsdom-environment.ts` (a copy of Vitest 3's built-in environment, there only because `jsdom` lived in `web/`) broke: `vitest/environments` is gone, and after moving its imports to `vitest/runtime` the run still logged 51 "Right-hand side of 'instanceof' is not callable" errors. Vitest could not serialise an unhandled rejection because a global it checks (`Uint8Array`) was not a constructor inside that hand-made environment. Replaced it with Vitest's maintained built-in `"jsdom"` environment (`environmentOptions.jsdom`: url `http://localhost:5173/`, `pretendToBeVisual`) and added `jsdom` ^29.1.1 as a root devDependency so Vitest can load it. The custom file is deleted; `web/README.md` and `reference/0003-web-modules-and-libraries.html` updated.
- **Benchmarks:** Vitest 5 has no global `bench`; a benchmark now runs inside a test (`test(name, async ({ bench }) => bench(...).run())`). The three benchmarks in `tests/benchmarks/domain-and-analytics.bench.ts` are ported with the same bodies; `npm run bench` passes 3/3.
- **Stryker:** `@stryker-mutator/vitest-runner` peer-accepts `vitest >=2.0.0`, so it is compatible; not run here. It still appears in `npm audit` only through `@stryker-mutator/core` (minimatch), unchanged.
- `npm audit`: after ticket 01 65 (critical 4) → after this ticket **61 (critical 1, high 16, moderate 40, low 4)**. No `vitest`, `@vitest/*` or `tinypool` advisory remains. The last critical, `cross-spawn` 7.0.6, was already on `main` and is out of scope.

**Checks.** typecheck and typecheck:web clean; full vitest 132 files passed, 1 skipped / 1808 passed, 11 skipped, 0 errors (web project alone 51 files / 628 tests); `npm run test:postgres:real` 41/41; `npm run bench` 3/3; coverage still reports (api project: statements 92.96%, lines 92.78%); lint 27; lint:web clean; lint:boundaries 6; build:web OK.
