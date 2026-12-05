# 02: The teacher chooses the survey at Setup, and Round 2's end follows it

**What to build:**
- **Game Setup** gains "Include a feedback survey", a checkbox that is on by default. When the chosen pack's `hasPerceptionSurvey` is false, it is off and disabled, with "This pack has no survey." The summary line mentions the choice, and the create body always sends `includeSurvey`.
- **Round 2's summary.** The teacher's Next follows `state.includeSurvey`:
  - **true:** "Start the feedback survey →" advances twice in sequence, into `posttest` and then `feedback-survey`. The class never sees a Post-test screen.
  - **false:** "Show results →" ends the game into Results with the existing end call. It needs no two-click confirm here.
- **Post-test** (view `"assessment"`):
  - Both roles see a waiting card in place of "coming soon": "Round play is over. Your teacher will start the feedback survey next."
  - The teacher's Next reads "Start the feedback survey →" (one advance) or "Show results →" (end).
- **Rules in code.** The Next label and action are pure functions of the phase and `includeSurvey`, in `session-phase` and `phase-actions`. The old "Start the post-test →" label is gone.

**Blocked by:** 01 (The session knows whether there's a survey and who has answered)

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: the Next label and action for `round-2:round-summary` and `posttest`, with and without the survey; the Setup rule for a pack without a survey.
- [x] Screen test: the Setup checkbox is on by default and disabled for a pack without a survey; `includeSurvey` is in the create body.
- [x] Screen test: with the survey, Round 2's Next records two advance requests in order and lands on the survey phase; without it, one end request is recorded and Results shows.
- [x] Screen test: Post-test shows the waiting card for both roles, and the teacher's Next.
- [x] Manual check (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`): a game with the survey goes from Round 2's summary straight to the survey; a game without it goes straight to Results.

## Comments

**Built (2026-12-05).**
- **Rules.** `session-phase.nextPhaseLabel(phase, includeSurvey)`: from `round-2:round-summary` and `posttest` it reads "Start the feedback survey →" (survey) or "Show results →" (no survey); `posttest` has no entry label any more, so "Start the post-test →" is gone. `leadsToSurveyOrResults(phase)` names those two phases. `phase-actions.nextAction(phase, includeSurvey)` returns `"advance" | "advance-twice" | "end"`.
- **Setup.** `game-setup.includesSurvey(pack, wanted)` and `NO_SURVEY_SENTENCE`; `SetupPack` gained `hasPerceptionSurvey`. `setupSummary(pack, timers, includeSurvey)` ends "· Feedback survey: on|off". `classroomGameRequest(packId, timers, includeSurvey)` always sends `includeSurvey`. The page keeps the teacher's wish (`wantsSurvey`, default true) apart from the pack rule, so switching back to a pack with a survey restores the tick. The checkbox sits in step 3 above the summary (`.field label.check` style).
- **Next.** `useAdvanceIntoSurvey` (session-hooks) sends two advances in sequence. It shows Post-test's state in the cache between them, so if the second fails the game sits in Post-test, whose Next starts the survey. It sends the second only if the first really landed in `posttest`. `usePhaseAction`'s call now gets a `show(state)` callback. "Show results →" runs the existing `useEndGame` with no confirm. `End game` (with its confirm) stays in the bar.
- **Post-test.** View `"assessment"` → `PostTestView`: heading "Waiting for your teacher" and the sentence "Round play is over. Your teacher will start the feedback survey next." for both roles.
- **Web types/fixtures.** `PublicSessionState.includeSurvey`, `SessionParticipantView.surveySubmitted`, and `CreateSessionRequest.includeSurvey?` were added. `sessionState()` defaults `includeSurvey: true` (override `includeSurvey`), and each participant gets `surveySubmitted: learner.surveySubmitted ?? false` (`Learner.surveySubmitted?`, ready for 03/04). `packListItem` takes `hasPerceptionSurvey`.
- **Verify skill.** `features/game-setup.md` (checkbox, summary, new `setup-survey-choice` bullet with this run), `SKILL.md` route table, and `features/results-teacher-class.md`: its browser recipe clicked Next at Round 2 results to reach the Posttest. That click now skips Post-test, so the recipe now reaches Post-test with one advance from the teacher tab's own seat.

**For later tickets.** `feedback-survey` still renders `ComingSoonView` (03/04). `sessionScreenReplies("posttest")` needs nothing new (the card makes no request).

**Red → green cycles.**
1. `session-phase` "labels … in a game with the feedback survey" + "leads … straight to Results when the game has no survey" → red (received "Start the post-test →"). Green: the `includeSurvey` parameter and `leadsToSurveyOrResults`.
2. `phase-actions` "what the teacher's Next does" (4 cases) → red (`nextAction is not a function`). Green: `nextAction`.
3. `game-setup` "the feedback survey choice" → red (`includesSurvey is not a function`). Green: `includesSurvey` + `NO_SURVEY_SENTENCE`.
4. Setup screen (4 tests: default on + body, untick → false, no-survey pack disabled + sentence + false, the choice kept when switching packs). Red: no checkbox. The existing exact-body test also went red, and was updated with `includeSurvey: true` and the summary strings. Green: the checkbox, summary and body. The four were written together, not one per cycle. The "kept when switching packs" test had no separate red: it passed with the same change.
5. `survey-next.test.tsx` (6 tests: Round 2 with/without the survey, Post-test card for both roles, Post-test Next with/without). Red: no "Start the feedback survey →" (the controls still called the one-argument label), no card. Green: `useAdvanceIntoSurvey`, the `nextAction` wiring and `PostTestView`. These six were also written as one batch. The "in sequence" test (first advance held pending, then only one request seen) was proved by temporarily sending both advances with `Promise.all`: it failed, then was restored.
- `round-summary.test.tsx`'s Round 2 label row changed from "Start the post-test →" to "Start the feedback survey →" (the fixture default is `includeSurvey: true`).

**Checks.** typecheck ok; typecheck:web ok; vitest (`--no-file-parallelism`) 104 files / 1559 tests pass; lint 29 (baseline); lint:web clean; lint:boundaries 6 (baseline); build:web ok. No server change, so no BDD run.

**Manual check** (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`, run `sv02-20261205T1944`, evidence in `.verification/sv02-20261205T1944/survey-choice/`). Game A, survey on, Asha in a second tab: the Setup box was ticked, with "Feedback survey: on". Round 2's results showed "Start the feedback survey →". One click sent two `POST …/phase -> 200`, and the teacher landed on "FEEDBACK SURVEY" with "Finish the game →". Asha's pill history never read "POST-TEST". Game B, unticked, "· Feedback survey: off": Round 2's results showed "Show results →". One click sent one `POST …/end -> 200` with no confirm, then Results (the three headings, Start a new game). Not checked in the browser: a pack without a survey (the built-in pack has one; covered by the screen test).
