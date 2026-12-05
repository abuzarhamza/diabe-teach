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

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: the Next label and action for `round-2:round-summary` and `posttest`, with and without the survey; the Setup rule for a pack without a survey.
- [ ] Screen test: the Setup checkbox is on by default and disabled for a pack without a survey; `includeSurvey` is in the create body.
- [ ] Screen test: with the survey, Round 2's Next records two advance requests in order and lands on the survey phase; without it, one end request is recorded and Results shows.
- [ ] Screen test: Post-test shows the waiting card for both roles, and the teacher's Next.
- [ ] Manual check (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`): a game with the survey goes from Round 2's summary straight to the survey; a game without it goes straight to Results.
