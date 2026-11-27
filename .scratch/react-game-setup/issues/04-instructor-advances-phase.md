# 04: Instructor moves the class to the next phase

**What to build:** On the game screen, an instructor seat gets a control bar holding the phase timer (once 03 has landed) and "Next phase →".
- The button is labelled with the phase it leads to, for example "Start Round 1 →" or "Start Round 2 · new board →". The labels come from the phase sequence in `session-phase`, and `phaseScreen` gates whether the button shows.
- Pressing it sends `{ action: "advance" }` with the instructor's Capability Token.
- The screen updates at once from the reply's state. Learners follow on their next poll.
- Every control is disabled while the request is in flight.
- A 409 reply shows "The game had already moved on" and refetches the state. The 409 codes are `INVALID_PHASE_TRANSITION`, `CONCURRENT_UPDATE_CONFLICT` and `SESSION_ALREADY_COMPLETED`.
- A 403 reply shows the existing "this tab has no seat" screen.
- In `completed`, the bar is replaced by "Start a new game", which links to `/setup`.
- Learner seats never see the bar.

The OpenAPI descriptions are corrected:
- `transitionSessionPhase`: only the instructor may call it (403 `FORBIDDEN_ROLE` otherwise), and an `advance` from `completed` returns 200 with the state unchanged.
- `AdjudicationMode`: the value is stored and echoed back, but not yet enforced.

**Blocked by:** 01 (Teacher starts a Classroom Game from Game Setup)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: an instructor seat in `pretest` sees "Next phase →" labelled for `trial-orientation`; a learner seat sees no bar.
- [ ] Screen test: pressing it sends the advance body with the instructor's Capability Token, and the next phase shows from the reply, with no poll needed.
- [ ] Screen test: the button is disabled while pending; a 409 shows the message and a fresh state request is recorded.
- [ ] Screen test: in `completed`, "Start a new game" links to `/setup`.
- [ ] The OpenAPI descriptions are corrected; the contract tests stay green.
- [ ] Manual check: with the teacher and a learner in two browser contexts, Next phase moves the learner within about 2 s.
