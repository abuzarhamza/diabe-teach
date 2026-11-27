# 05: +1 min and End game

**What to build:**
- **"+1 min".** The instructor's control bar shows it only when `phaseScreen(...).canExtend` holds and the phase timer says the phase has a countdown, so it is hidden in teacher-paced phases, round summaries and `completed`.
  - Pressing it sends `{ seconds: 60 }` with the instructor's Capability Token.
  - The timer jumps at once from the reply.
  - It also reopens a phase whose time has already run out, because the server moves the deadline from whichever is later, the deadline or now.
- **"End game".** It needs a second, confirming click, done in the page with no browser `confirm()`.
  - The second click sends the end call, with no body.
  - The screen moves to `completed` from the reply.
- Both buttons follow 04's pending and 409 handling (including `PHASE_HAS_NO_TIMER`).

**Blocked by:** 03 (Phase timer for everyone), 04 (Instructor moves the class to the next phase)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: "+1 min" is shown in a timed `round-1:chain-mapping`, and hidden for a null deadline, a round summary and `completed`.
- [ ] Screen test: "+1 min" sends `{ seconds: 60 }` with the instructor's token, and the badge shows the new time from the reply; it works on an expired phase ("Time's up" becomes a countdown).
- [ ] Screen test: one click on End game only arms it (no request recorded); the second click sends the end call and shows `completed`; the arm can be cancelled.
- [ ] Manual check: on a timed round, +1 min moves the deadline on the teacher's screen and on the learner's; End game ends it for both.
