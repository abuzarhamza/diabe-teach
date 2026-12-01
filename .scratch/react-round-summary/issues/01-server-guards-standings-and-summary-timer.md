# 01: The server guards the standings and the summary timer

**What to build:**
- **`getRoundStandings` refuses a bad round number.** A `roundNumber` other than 1 or 2 (for example `3` or `x`) gets 400 `INVALID_REQUEST_BODY` with `details { field: "roundNumber", reason }`, parsed the same way the chain-list route does. Rounds 1 and 2 behave as before.
- **No "+1 min" in a round summary.** `extendSessionPhase` in `round-1:round-summary` or `round-2:round-summary` is refused with 409 `PHASE_HAS_NO_TIMER`, so a summary never gains a deadline. Extending a timed round phase still works, and `completed` keeps its 409 `SESSION_ALREADY_COMPLETED`.
- **The contract (`docs/api/openapi.yaml`) changes in this same commit.** `getRoundStandings` gains the 400 response, and `extendSessionPhase` documents the summary refusal. The descriptions of today's standings behaviour were already added in `c5a2e53`. Regenerate the generated request-schema module if the edits reach it.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] Route test: round `3` and round `x` get 400 with `details.field` `roundNumber`; rounds 1 and 2 still return standings.
- [x] Standings tests filling today's gaps:
  - equal longest, more approved ranks first
  - equal on both keys gives consecutive ranks in order of first approved chain
  - `isFinalized` is false in chain-mapping and true in the round summary
  - a learner who left still ranks
- [x] Extend test: both round summaries get 409 `PHASE_HAS_NO_TIMER`; a timed `round-1:chain-mapping` still extends.
- [x] BDD: one step in the session journey for the standings 400 or the summary extend refusal; that feature alone passes on `dev:local`.
- [x] Contract and generated-schema tests stay green.

## Comments

**Built (2026-11-30):**
- `netlify/functions/sessions/get-standings.ts` parses `roundNumber` like the chain-list route ("1" or "2" only) and refuses anything else with 400 `INVALID_REQUEST_BODY`, `details { field: "roundNumber", reason: "must be one of: 1, 2" }`. The chain-list route keeps its older `details { roundNumber }` (not changed here).
- `GameSession.extendPhase` now refuses any phase whose `PHASE_TIMER_FIELD` is `null` with `PhaseHasNoTimerError` (409 `PHASE_HAS_NO_TIMER`), after the `completed` check, so `completed` keeps 409 `SESSION_ALREADY_COMPLETED`. The error message is now "Phase 'X' has no timer to extend." (it no longer says "instructor-driven").
- Contract: `getRoundStandings` gains a 400; `extendSessionPhase`'s 409 and `phaseEndsAt` describe the summary refusal. The generated request-schema module did not change (path params only). The Bruno docs of both requests are updated (the standings one also had a stale 200 shape) and `api-docs.html` regenerated.
- BDD: the "Phase jump refusals, invalid round number…" scenario now also asks for round 3 standings (400 naming `roundNumber`), using existing steps.

**For later tickets:** the standings API is unchanged for rounds 1 and 2: consecutive ranks on full ties, only learners with an approved chain, left learners still ranked, `isFinalized` true from the round's summary on. The web never needs to guard the summary "+1 min" beyond hiding it; the server refuses it.

**Red → green cycles:**
1. `refuses round 3/x with 400 naming roundNumber` → red (200); green with `parseRoundNumber` in the standings route.
2. `ranks more approved chains first when the longest chains are equal`, `gives learners equal on both keys consecutive ranks in order of their first approved chain`, `is not finalized during chain mapping and is finalized in the round summary`, `still ranks a learner who left`, `returns round 2 standings in round 2` → these pin existing behaviour, so they passed at once; each was checked against a temporary mutation of the use case (count tie-break removed; `isFinalized` forced true; left learners skipped), which made them fail, then the source was restored.
3. `refuses round-1/round-2:round-summary with 409 PHASE_HAS_NO_TIMER and leaves it without a deadline` → red (200, the summary gained a deadline); green with the `PHASE_TIMER_FIELD` check in `extendPhase`. The timed `round-1:chain-mapping` extension test still passes.
