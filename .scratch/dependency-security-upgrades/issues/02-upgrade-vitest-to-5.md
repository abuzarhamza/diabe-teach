# 02: Upgrade Vitest to 5

**What to build:** `npm test` runs on Vitest 5.1.2 with the same "api" and "web" projects and the same results, and the Vitest advisories are gone.

**Blocked by:** None (can start immediately; done after 01 to keep one change at a time)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] `vitest` and `@vitest/coverage-v8` ^5.1.2.
- [ ] `vitest.config.ts` uses `test.projects` instead of the removed `test.workspace`; both projects run.
- [ ] Full vitest: 132 files passed, 1 skipped; 1808 passed, 11 skipped. `npm run test:postgres:real` 41/41. Coverage still reports.
- [ ] typecheck, typecheck:web, lint (27), lint:boundaries (6) no worse; `npm audit` before/after recorded; the vitest/tinypool/coverage advisories gone.
- [ ] Stryker's vitest runner compatibility recorded.
