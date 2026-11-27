# 03: Phase timer for everyone in the game

**What to build:** Teacher and learners see how long the current phase has left, on the game screen, for every phase:
- **`MM:SS` counting down every second.** Minutes are not capped at 59.
- **A "low" look** under 30 s.
- **"Time's up"** once the deadline has passed.
- **"Teacher-paced"** when `phaseEndsAt` is null.
- **No timer at all** when the phase has no countdown, which the server signals with `phaseEndsAt == phaseStartedAt` (round summaries and `completed`).

The rules are plain functions of `phaseStartedAt`, `phaseEndsAt` and `now`, in a domain module beside `session-phase`:
- seconds left, rounded up and never negative
- whether the phase is instructor-driven
- whether it has a countdown
- whether it has expired
- whether it is inside the grace window (5 s, the server's `SUBMISSION_GRACE_PERIOD_SEC`, kept as one named constant)
- whether it is low
- the `MM:SS` text

A once-a-second clock in the api layer runs only while something subscribes to it. It is read with `useSyncExternalStore`, never `useEffect`, and tests can fake it.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: null deadline; no countdown (`phaseEndsAt == phaseStartedAt`); seconds left with rounding; expiry; the grace window edges (exactly 5 s inside, just past it outside); low; `MM:SS`, including 90:00.
- [ ] Screen test with the faked clock: the badge counts down from the state's `phaseEndsAt`, turns low, shows "Time's up", and shows "Teacher-paced" for a null deadline. It is absent in a round summary. Teacher and learner seats both see it.
- [ ] `npm run lint:web` passes with no `useEffect`.
