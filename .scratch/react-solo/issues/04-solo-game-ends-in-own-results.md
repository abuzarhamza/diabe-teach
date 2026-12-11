# 04: A solo game ends in the player's own Results

**What to build:** The end of a Solo Practice game.
- **Round 2's summary** Next ends the game straight into Results (the next-action rule already ends when `includeSurvey` is false; make sure it holds for the solo seat), with no Post-test or survey screen. If a solo game is ever in `posttest` or `feedback-survey`, Next moves on.
- **Results** (`completed`): the learner's own report, with class-average columns and "class" wording hidden for `mode: "solo"`; the test sections keep their "not taken" states.
- **End game** at any phase: confirm worded for one player ("End your practice game?"), then Results.
- **Practise again** at `completed` links to `/login` (in place of the teacher's "Start a new game").

**Blocked by:** 03

**Status:** done

**Spec:** `../spec.md`

- [x] Pure test: next action from Round 2's summary for a solo game is "end".
- [x] Screen test: Round 2 summary Next sends end with the instructor token and shows Results.
- [x] Screen test: solo Results has no class-average text; a classroom learner's Results unchanged.
- [x] Screen test: End game confirm wording for solo; "Practise again" goes to `/login`.
- [x] Manual check in real Chrome (a whole solo game); all checks no worse.

## Comments

**Built (2026-12-10).**
- **Domain.** `nextAction(phase, includeSurvey, role = "instructor")`: a solo game never has the survey, so its Next from Round 2's results or Post-test is always "end" (even if the state ever said `includeSurvey: true`); from `feedback-survey` it advances. `nextPhaseLabel` agrees ("Show results →" for solo). `phaseScreen("completed", "solo")` now has `canStartNewGame: true` (the field now means "a way to play again": the teacher's "Start a new game", the solo player's "Practise again"). `howToPlayRules(boardConfig, solo)` swaps the peer-review line for "In review, you rule on your own chains: approve them or not. Only chains you approve score."
- **Screens.** `SoloPhaseView` shows `LearnerResultsView` at `completed` and a new `SoloSkippedView` in Post-test / the survey ("Solo Practice has no Post-test or feedback survey. Go on to see your results."), where Next moves on. `LearnerResultsView` hides every class average and the class topics line when `state.mode === "solo"` (`StageCard`'s class props are now optional); the "not taken" sentences are unchanged. `InstructorControls` passes the role to `nextAction`, words End game's confirm "End your practice game?" / "Yes, end it" for solo, and at `completed` links "Practise again" to `/login`. `ChainStatus`/`ChainCard` take a `ruler` ("teacher" | "you"): the solo review and the solo summary's My chains read "· your ruling 🔒"; classroom unchanged. `OrientationView` passes `solo` to `HowToPlayPanel`.
- **Test support.** `sessionScreenReplies("completed", "solo")` serves the learner's Results (participant analytics); `session-replies.test.tsx` has the row.

**Not done / for later.** The solo seat stays in the tab's seat store after "Practise again" (harmless: a new game gets its own seat). The Lobby's How to play (classroom only) still uses the class wording, as intended. The last How to play line ("ranks you") is kept for solo.

**Red → green cycles.**
1. `phase-actions.test.ts` "ends a solo game from Round 2's results…even if the state ever said the survey is on" and "moves a solo game on from Post-test…" → red (`expected 'advance-twice'`/`'advance'` to be `'end'`); green with the role parameter.
2. `session-phase.test.ts` "names Next from Round 2's results \"Show results →\"…" → red (`Start the feedback survey →`); green with `role !== "solo"` in `nextPhaseLabel`.
3. `solo-results.test.tsx` "round 2's summary Next ends the game with the instructor token and shows the player's Results" → red (no "Keywords you never used": placeholder); green with `LearnerResultsView` in `SoloPhaseView` (+ role into `nextAction` in the bar).
4. "shows the tests as not taken and the topics crossed, with no class average anywhere" → red ("Class average 0 of 2 topics"); green with the `solo` flag in the report.
5. "gives the test figures as the player's own…without class averages" → passed at once (cycle 4); proved by forcing `solo={false}`: both Results tests failed ("Correct: 60%Class average 60%"); restored.
6. "asks \"End your practice game?\" at any phase…" → red (no such group); green with the solo confirm words.
7. "offers \"Practise again\" at Results…" → red (no link), with `session-phase.test.ts` "shows the solo player their Results at the end…" → red (`canStartNewGame: false`); green with `canStartNewGame: !open` for solo and the `/login` link.
8. `solo-rounds.test.tsx` "shows a ruled chain in review as \"Approved · your ruling 🔒\"" → red ("teacher ruling"); green with `ruler` on `ChainCard`/`ChainStatus` (a first green attempt read "you ruling" and stayed red, fixed with a words map).
9. "shows it in the round summary's My chains…too" → red ("teacher ruling"); green with `ruler` from `reviewed === "self"` in `MyChains`. Classroom "· teacher ruling" stays pinned by `rulings-and-refusals.test.tsx` (proved: changing the teacher words failed 3 tests; restored).
10. `solo-session-shell.test.tsx` "tells the solo player they rule on their own chains, with no classmates or teacher" → red; green with `howToPlayRules(…, solo)`. "keeps the class's peer review rule for a learner in a classroom game" passed at once; proved by passing `solo` always (failed); restored.
11. `solo-results.test.tsx` "from Post-test, \"Show results →\" ends the game…; the screen says the phase is not played" → red (Coming soon placeholder); green with `SoloSkippedView`. The feedback-survey test passed at once on Next (domain rule from cycle 1); its sentence assertion was added after the view existed.

**Checks.** typecheck, typecheck:web, vitest `--no-file-parallelism` (117 files, 1697 tests), lint (29, baseline), lint:web, lint:boundaries (6, baseline), build:web: all pass. No server change, so no BDD run.

**Manual check** (run `verify-solo04-end`, dev:prototype, real Chrome, started signed out): Start Solo Practice as Asha → trial round How to play reads the solo review line (no classmate/teacher). Round 1: one 4-keyword chain submitted (201), review → Approve (`…/adjudicate -> 200`), card "Approved · your ruling 🔒", same in Round 1 results' My chains. Round 2 with no chains, Next labels "Start Round 2 review →", "Show Round 2 results →", "Show results →". Clicking "Show results →" sent `POST …/end -> 200` (no extra advance) and `GET …/analytics -> 200`; pill "Solo Practice · Results", Pretest "You didn't take the Pretest…", "Your approved chains crossed 4 of 7 topics.", no text containing "class", no control bar, link "Practise again -> /login". Clicking it opened /login; a second game's End game in the trial round asked "End your practice game?" / "Yes, end it" / Cancel and ended into Results (`POST …/end -> 200`). No console errors.

