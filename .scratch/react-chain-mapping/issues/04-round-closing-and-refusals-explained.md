# 04: Round closing and refusals explained

**What to build:**

**Time:**
- **Open while there is time.** Submit stays available while the phase has time left, during the 5-second grace window after `phaseEndsAt` (the phase-timer's `SUBMISSION_GRACE_PERIOD_SEC`), and for as long as the round is teacher-paced (`phaseEndsAt` null). One "submissions open" helper beside the phase-timer rules decides this.
- **Closed afterwards.** Once the round has closed, the board and every builder control are disabled, and the builder says "Time's up. Wait for your teacher to start peer review." A "+1 min" from the teacher reopens it on the next state.

**Refusals,** in learner words in the error banner, with focus moved to it and the draft kept:

| server reply | message |
|---|---|
| 409 `PHASE_CLOSED_FOR_SUBMISSIONS` | "The round has closed." |
| 409 `CHAIN_ALREADY_SUBMITTED` | "You've already submitted this chain." |
| 403 `PARTICIPANT_HAS_LEFT` | "You've left this game." |
| 422 `CHAIN_TOPOLOGY_INVALID` | the server's `details.reason` |
| 409 `CONCURRENT_UPDATE_CONFLICT` | "Try again." |
| network failure | a plain network message |

A 403 `FORBIDDEN_ROLE` shows the existing "this tab has no seat" screen.

**Blocked by:** 03 (Learner submits a chain and sees My chains)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: "submissions open" holds before the deadline, at exactly +5 s and for a null deadline, and does not hold at +5.001 s.
- [ ] Screen test with the faked clock: Submit is usable at 4 s past the deadline; at 6 s the builder is disabled with the closed message; a later state with an extended `phaseEndsAt` reopens it.
- [ ] Screen test: each refusal shows its message, focus is on the banner, and the draft (path and story) survives.
- [ ] Screen test: a 403 `FORBIDDEN_ROLE` shows the no-seat screen.
