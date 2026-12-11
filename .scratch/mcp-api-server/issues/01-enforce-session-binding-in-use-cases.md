# 01: Enforce session-binding inside all 12 session-scoped use cases

**What to build:** Calling any of the 12 session-scoped application use cases directly with a **Capability Token** minted for a different **Game Session** is always refused with `ForbiddenRoleError`, even without HTTP middleware standing in front of it. Existing HTTP behaviour stays unchanged.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] Every session-scoped application use case (get session state, transition phase, extend phase, end session, leave session, list round chains, submit concept chain, adjudicate concept chain, get round standings, submit assessment attempt, submit perception survey, get session analytics) verifies that the verified **Capability Token**'s `sessionId` matches the requested `sessionId` and throws `ForbiddenRoleError` on mismatch before mutating or reading sensitive state.
- [x] Direct use-case tests prove a cross-session `instructor` or `participant` **Capability Token** is refused with `ForbiddenRoleError` across all 12 session-scoped use cases without relying on HTTP handlers.
- [x] Same-session `instructor` and `participant` calls keep working identically through both direct use-case calls and existing HTTP handler tests.
- [x] Typecheck, lint, boundary lint (no new violations), and the full existing Vitest suite stay green.

## Comments

**Built (2026-12-11):** Added `CapabilitySessionGuard.assertMatchesSession` in `src/application/services/capability-session-guard.ts` and invoked it at the start of `execute` in all 12 session-scoped use cases. Verified red → green with `tests/security/session-binding-use-cases.test.ts` (all 12 use cases reject foreign `sessionId` with `ForbiddenRoleError`), `npm run typecheck`, `eslint`, and `npm run lint:boundaries` (6 pre-existing baseline violations, 0 new).
