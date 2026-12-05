# 04: The teacher sees who has answered

**What to build:** In `feedback-survey`, the instructor seat sees, in place of "coming soon":
- **"N of M learners have answered."** It counts the learners still in the game, from `participants[].surveySubmitted`, in a polite live region.
- **The roster,** with a tick beside each learner who has answered and "(left)" for learners who left.
- **No answers,** ever: neither ratings nor comments are shown.
- **A no-survey notice,** "This game has no feedback survey.", when the pinned pack has no survey items.
- **The control bar,** unchanged: "Finish the game →", plus the timer if one is set.

**Blocked by:** 03 (Learners answer the feedback survey)

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: the answered count, with learners who left excluded.
- [x] Screen test: "N of M" and the ticks follow the state's `surveySubmitted`; a learner who left is marked and not counted; no ratings or comments appear.
- [x] Screen test: the no-survey notice for a pack without survey items; "Finish the game →" is present.
- [x] Manual check (three tabs): one learner answers, and the teacher sees "1 of 2" and that learner's tick within about 2 s; the teacher finishes the game into Results.

## Comments

**Built (2026-12-05).**
- **Domain (`web/src/domain/feedback-survey.ts`).** Added `surveyAnsweredCount` (counts active learners `leftAt === null` and how many have `surveySubmitted === true`, excluding departed learners from both N and M even if they answered before leaving), `surveyAnsweredSentence` (`"N of M learners have answered."`), and `surveyRoster` (state order, `" (left)"` suffix for departed learners, `left` and `answered` flags). Documented in `web/src/domain/README.md`.
- **Teacher screen (`web/src/features/game-session/views/TeacherSurveyView.tsx`).** Routed in `SessionShellPage.tsx` for `screen.view === "survey"` when `seat.role === "instructor"` (replacing `ComingSoonView`). Reads the pinned Pack Version via `usePinnedPack(state.packId, state.packVersion)`: shows `"This game has no feedback survey."` when `surveyItems(pack).length === 0`; otherwise renders `"N of M learners have answered."` in a polite live region (`aria-live="polite"`), the `Learners` roster with a green `✓` tick (plus visually-hidden `"answered"` text for screen readers) beside each learner who has answered and `"(left)"` (dimmed via `.roster li.left`) for learners who left, and `"Individual ratings and comments are never shown here."` Never renders any ratings, comments, or form controls. Control bar (`InstructorControls`) is unchanged (`"Finish the game →"`, plus the countdown timer when `phaseEndsAt` is set).
- **Test support.** Widened `needsPinnedPack` in `web/tests/support/session-replies.ts` to cover both roles in `feedback-survey`, and updated `web/tests/support/session-replies.test.tsx` (`("feedback-survey", "instructor")` now expects `[STATE, PINNED_PACK]`).

**Red → green cycles.**
1. `feedback-survey.test.ts` (`surveyAnsweredCount` excluding departed learners even if they submitted before leaving, `surveyAnsweredSentence`, `surveyRoster` with `(left)` and `answered` flags) → red (`surveyAnsweredCount`, `surveyAnsweredSentence`, `surveyRoster` not functions). Green: implemented in `web/src/domain/feedback-survey.ts` and documented in `web/src/domain/README.md`.
2. `teacher-survey.test.tsx` (`"N of M learners have answered."` in `aria-live="polite"`, roster ticks and `(left)` without counting departed learners, no ratings/comments/inputs, `"Finish the game →"` and countdown timer) + `session-replies.test.tsx` (`feedback-survey` instructor) → red (`ComingSoonView` still rendered, no pinned pack request). Green: `TeacherSurveyView.tsx`, `SessionShellPage.tsx` routing, `.roster li.left` / `.roster .survey-tick` styles in `web/src/styles.css`, and `session-replies.ts`.
3. `teacher-survey.test.tsx` remaining screen tests (empty room `"0 of 0"`, clicking `"Finish the game →"` into class Results, and packs with `perceptionSurvey: null` or `items: []` showing `"This game has no feedback survey."` with `"Finish the game →"` and pinned-version URL check) — passed against the implemented view.

**Checks.** `typecheck` ok; `typecheck:web` ok; `vitest --no-file-parallelism` 107 files / 1,598 tests pass (+1 file, +9 tests); `lint` 29 (baseline); `lint:web` clean; `lint:boundaries` 6 (baseline, 0 in `web/src`); `build:web` ok (167 modules, 473.77 kB JS).

**Manual check** (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`, run `sv04-20261205T2104`, evidence in `.verification/sv04-20261205T2104/teacher-survey/`). `vweb doctor` healthy. In real headless Chrome (CDP) across 3 tabs: Tab 1 (Teacher signed in via UI, created a `diabe-teach` 1.0.0 session with no round timers and `Include a feedback survey` checked), Tab 2 (`Asha`) and Tab 3 (`Ben`) joined by room code, and the teacher advanced to `Feedback survey` (`Start the feedback survey →` from Round 2 results). Confirmed Tab 1 initially showed `"0 of 2 learners have answered."` (`aria-live="polite"`), `Asha` and `Ben` with no ticks, zero inputs, `"Teacher-paced"`, and `"Finish the game →"`. In Tab 2, `Asha` rated all 9 statements, added a comment, and submitted (`"Thanks, your answers are in."`). Tab 1 updated live in 1,016 ms (~1.0 s) to `"1 of 2 learners have answered."` with `Asha ✓` and `Ben` unticked (no ratings or comments shown); Tab 3 (`Ben`) still showed the 9-statement form. Tab 1 clicked `"Finish the game →"` and transitioned cleanly to Results (`"The class before and after"`, `"Chain Diversity Index"`, `"Board Neglect Heatmap"`, `"Start a new game"`). Visually inspected all 4 PNG screenshots (`03-teacher-initial.png`, `05-learner1-submitted.png`, `07-teacher-after-one.png`, `10-teacher-results.png`); no tokens shown. Cleaned up via `cleanup.sh` (ports 8888 and 5173 free, `vars.json` deleted).
