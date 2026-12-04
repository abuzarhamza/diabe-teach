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

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: the rule lines for a 7×7 board with minimum 4, and for a 5×6 board with minimum 3.
- [x] Screen test (learner and instructor seats): in `trial-orientation` the orientation view shows How to play with the pack's board size and minimum; the recorded pack request is `…/versions/{packVersion}`.
- [x] Screen test: in `pretest` the Lobby shows the same panel tagged "Read while you wait", for both roles.
- [x] Screen test: a failed pack read shows the error banner.
- [x] The updated join-session and instructor-advance tests pass; the contract and generated-schema tests stay green.
- [x] Manual check (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`): the Lobby and then the trial round show the rules for the built-in pack.

## Comments

**Built (2026-12-03).**
- `web/src/domain/orientation.ts`: `howToPlayRules(boardConfig | null)` gives the 8 rule lines. With `null` (pack not read yet, or the read failed), the board-size and minimum lines are left out and the other 6 still show. Also `PACK_READ_ERROR_SENTENCE`.
- `views/HowToPlayPanel.tsx`: a `section` labelled "How to play" (`h2#how-to-play-heading`, tag in `.eyebrow`, rules in `ol.rules`). Used by `LobbyView` ("Read while you wait", under the roster/session grid) and the new `views/OrientationView.tsx` ("Trial round"). Each view calls `usePinnedPack(state.packId, state.packVersion)` itself and shows the `ErrorBanner` above the panel when the read fails.
- `SessionShellPage` routes view `"orientation"` to `OrientationView` for both roles (keyed by `roundViewKey` as before). The control bar and Leave are unchanged.
- `usePinnedPack` now refetches every `PINNED_PACK_RETRY_MS` (2 s) **only while the query is in error** (`refetchInterval` as a function of the query status), so "the read retries" holds after TanStack's own retries are spent. This also applies to the Results views.
- Contract: `CalibrationExample.invalidReason` is in `required` (type unchanged). `request-schemas.generated.ts` was regenerated (the `required` array changes in the two pack request bodies). Bruno and api-docs have no examples (`calibrationExamples: []`), so they are unchanged. The web `CalibrationExample` gains `invalidReason: string | null`.
- `session-phase.ts` comment: `pretest` is the Lobby; ticket 06 was dropped.

**For tickets 02 and 03.**
- Fixture `calibrationPackDetail()` in `web/tests/support/pack-fixtures.ts` (id `diabe-teach`, version `1.0.0`, boardConfig 3×3 min 3, 9 cards from `CALIBRATION_LABELS`, the same labels and ids as `session-fixtures`' `boardView()`). Examples, hand-checked: `valid-uptake` Insulin (0,0) → GLUT4 (0,1) → Glucose (0,2) → Glycogen (1,1), all touching; `broken-secretion` Pancreas (2,0) → Beta cell (2,1) → Insulin (0,0), broken at step 2 → 3 (index 1 → 2). `packDetail()`'s `ex1` now has `invalidReason: null`.
- Since the Lobby now reads the pack, **every screen test that renders `pretest` or `trial-orientation` must stub the pinned pack read**. `session-fixtures` has `pinnedPackReplies()` for that (the default state's `diabe-teach` 1.0.0); it is spread into game-setup, instructor-advance, join-session, learner-leave and phase-timer.
- `OrientationView` already holds `pinned` (the pack), so the examples and practice board can hang off it; replace them with the banner on error, as the spec says.

**Red → green cycles (in order).**
1. `orientation.test.ts` "states a 7 × 7 board and a minimum of 4 …" (+ the 5 × 6 / 3 case) → red: no module; green: `howToPlayRules`.
2. `orientation-view.test.tsx` "shows a participant/instructor seat How to play with the pinned pack's board size and minimum" → red: no "How to play" region (coming soon); green: `HowToPlayPanel`, `OrientationView`, the shell route, the `invalidReason` web type. The test filters requests by `GET /api/v1/packs/diabe-teach/versions/1.0.0`.
3. "Lobby … tagged \"Read while you wait\"" (both roles) → red: no region in the Lobby; green: the panel and `usePinnedPack` in `LobbyView`.
4. "a pack that can't be read … says so in the error banner and still shows the rules that need no pack" (trial and pretest) → red: the banner showed but the rules list was empty; green: domain test "leaves out the board size and minimum lines when the pack is unknown (null)" (red: destructuring null), then `howToPlayRules(null)`.
5. "reads the pack again after a failure, and fills in the board size once the read succeeds" → red: no second read within 3.5 s (test client has `retry: false`); green: `refetchInterval` while in error in `usePinnedPack`.
- The updated join-session ("lands a learner who joins during the trial round on the trial round's How to play") and instructor-advance tests already passed once the route existed. I proved them by routing `"orientation"` back to `ComingSoonView`: both failed ("Unable to find role=\"region\" and name \"How to play\""), then I restored the route.

**Checks.** typecheck ✓, typecheck:web ✓, vitest (all, no file parallelism) 1489/1489 ✓, lint 29 (the known baseline), lint:web ✓, lint:boundaries 6 (the known baseline), build:web ✓. BDD `teacher-account-journey` (registers a pack, so it exercises the regenerated schema) on dev:local: 16/16 scenarios ✓.
**Manual check** (verify-diabe-teach-web, dev:prototype, no `VITE_API_KEY`, run `.verification/orientation-01/`): a learner joined in Chrome and the Lobby showed How to play "Read while you wait" with "7×7" and "at least 4". After a `vapi` advance, the trial round showed the same rules tagged "Trial round", with Leave and no "coming soon". There was one `GET /api/v1/packs/diabe-teach/versions/…` (cached across the advance). The teacher's seat in the trial round was checked in screen tests only, not in Chrome.

