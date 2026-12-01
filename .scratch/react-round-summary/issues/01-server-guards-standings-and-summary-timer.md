# 01: The server guards the standings and the summary timer

**What to build:**
- **`getRoundStandings` refuses a bad round number.** A `roundNumber` other than 1 or 2 (for example `3` or `x`) gets 400 `INVALID_REQUEST_BODY` with `details { field: "roundNumber", reason }`, parsed the same way the chain-list route does. Rounds 1 and 2 behave as before.
- **No "+1 min" in a round summary.** `extendSessionPhase` in `round-1:round-summary` or `round-2:round-summary` is refused with 409 `PHASE_HAS_NO_TIMER`, so a summary never gains a deadline. Extending a timed round phase still works, and `completed` keeps its 409 `SESSION_ALREADY_COMPLETED`.
- **The contract (`docs/api/openapi.yaml`) changes in this same commit.** `getRoundStandings` gains the 400 response, and `extendSessionPhase` documents the summary refusal. The descriptions of today's standings behaviour were already added in `c5a2e53`. Regenerate the generated request-schema module if the edits reach it.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Route test: round `3` and round `x` get 400 with `details.field` `roundNumber`; rounds 1 and 2 still return standings.
- [ ] Standings tests filling today's gaps:
  - equal longest, more approved ranks first
  - equal on both keys gives consecutive ranks in order of first approved chain
  - `isFinalized` is false in chain-mapping and true in the round summary
  - a learner who left still ranks
- [ ] Extend test: both round summaries get 409 `PHASE_HAS_NO_TIMER`; a timed `round-1:chain-mapping` still extends.
- [ ] BDD: one step in the session journey for the standings 400 or the summary extend refusal; that feature alone passes on `dev:local`.
- [ ] Contract and generated-schema tests stay green.
