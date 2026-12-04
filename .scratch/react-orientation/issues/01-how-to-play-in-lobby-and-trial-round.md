# 01: How to play, in the Lobby and the trial round

**What to build:**
- **The trial round.** In `trial-orientation`, both seats see the orientation view in place of "coming soon". It is routed from view `"orientation"` and keyed by `roundViewKey`. The teacher keeps the control bar ("Teacher-paced", "Start Round 1 →"), and the learner keeps Leave.
- **The How to play panel.** It is built from the pack's `boardConfig`. The rule lines are:
  - the board size (`rows × cols`)
  - keywords that touch (sideways, up or down, or diagonally)
  - no keyword twice
  - the minimum chain length
  - explain each link, then the story
  - submit as many chains as you like before time runs out
  - peer review, with the teacher having the final say
  - ranking by the longest approved chain, then the number approved

  Nothing is hard-coded to "7×7" or "diabetes".
- **The Lobby.** In `pretest`, `LobbyView` gains the same panel, tagged "Read while you wait". The trial round tags it "Trial round".
- **The pack.** It is read through `usePinnedPack(state.packId, state.packVersion)`. If the read fails, the error banner shows and the read retries.
- **The contract.** In `docs/api/openapi.yaml`, `CalibrationExample.invalidReason` becomes required and keeps the type `string | null`. Regenerate the request-schema module if the edit reaches it. The web `CalibrationExample` type gains `invalidReason: string | null`.
- **Behind the screen:**
  - a pure rules-text function in a new orientation domain module
  - a shared pack fixture with a small calibration board (3×3) and one valid and one invalid example, each with a hand-checked path
  - the stale ticket-06 comment in `session-phase` is replaced
  - the tests that pinned "Trial round … coming soon" (join-session, instructor-advance) are updated

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: the rule lines for a 7×7 board with minimum 4, and for a 5×6 board with minimum 3.
- [ ] Screen test (learner and instructor seats): in `trial-orientation` the orientation view shows How to play with the pack's board size and minimum; the recorded pack request is `…/versions/{packVersion}`.
- [ ] Screen test: in `pretest` the Lobby shows the same panel tagged "Read while you wait", for both roles.
- [ ] Screen test: a failed pack read shows the error banner.
- [ ] The updated join-session and instructor-advance tests pass; the contract and generated-schema tests stay green.
- [ ] Manual check (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`): the Lobby and then the trial round show the rules for the built-in pack.
