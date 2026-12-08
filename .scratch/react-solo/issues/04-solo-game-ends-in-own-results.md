# 04: A solo game ends in the player's own Results

**What to build:** The end of a Solo Practice game.
- **Round 2's summary** Next ends the game straight into Results (the next-action rule already ends when `includeSurvey` is false; make sure it holds for the solo seat), with no Post-test or survey screen. If a solo game is ever in `posttest` or `feedback-survey`, Next moves on.
- **Results** (`completed`): the learner's own report, with class-average columns and "class" wording hidden for `mode: "solo"`; the test sections keep their "not taken" states.
- **End game** at any phase: confirm worded for one player ("End your practice game?"), then Results.
- **Practise again** at `completed` links to `/login` (in place of the teacher's "Start a new game").

**Blocked by:** 03

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Pure test: next action from Round 2's summary for a solo game is "end".
- [ ] Screen test: Round 2 summary Next sends end with the instructor token and shows Results.
- [ ] Screen test: solo Results has no class-average text; a classroom learner's Results unchanged.
- [ ] Screen test: End game confirm wording for solo; "Practise again" goes to `/login`.
- [ ] Manual check in real Chrome (a whole solo game); all checks no worse.
