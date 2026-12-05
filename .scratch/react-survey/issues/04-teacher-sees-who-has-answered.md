# 04: The teacher sees who has answered

**What to build:** In `feedback-survey`, the instructor seat sees, in place of "coming soon":
- **"N of M learners have answered."** It counts the learners still in the game, from `participants[].surveySubmitted`, in a polite live region.
- **The roster,** with a tick beside each learner who has answered and "(left)" for learners who left.
- **No answers,** ever: neither ratings nor comments are shown.
- **A no-survey notice,** "This game has no feedback survey.", when the pinned pack has no survey items.
- **The control bar,** unchanged: "Finish the game →", plus the timer if one is set.

**Blocked by:** 03 (Learners answer the feedback survey)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: the answered count, with learners who left excluded.
- [ ] Screen test: "N of M" and the ticks follow the state's `surveySubmitted`; a learner who left is marked and not counted; no ratings or comments appear.
- [ ] Screen test: the no-survey notice for a pack without survey items; "Finish the game →" is present.
- [ ] Manual check (three tabs): one learner answers, and the teacher sees "1 of 2" and that learner's tick within about 2 s; the teacher finishes the game into Results.
