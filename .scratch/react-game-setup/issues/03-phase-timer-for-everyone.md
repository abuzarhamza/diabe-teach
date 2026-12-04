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

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: null deadline; no countdown (`phaseEndsAt == phaseStartedAt`); seconds left with rounding; expiry; the grace window edges (exactly 5 s inside, just past it outside); low; `MM:SS`, including 90:00.
- [x] Screen test with the faked clock: the badge counts down from the state's `phaseEndsAt`, turns low, shows "Time's up", and shows "Teacher-paced" for a null deadline. It is absent in a round summary. Teacher and learner seats both see it.
- [x] `npm run lint:web` passes with no `useEffect`.

## Comments

**2026-11-27, done.** What was built:
- `web/src/domain/phase-timer.ts`: `isInstructorDriven`, `hasCountdown` (compares the two instants with `Date.parse`, so differently written equal ISO strings still mean "no countdown"), `secondsLeft`, `isExpired` (`now > phaseEndsAt`), `isInGraceWindow`, `isLow` (under 30 s and not expired), `formatMinutesSeconds`, and `phaseTimerBadge(timing, now)` → `{ text, tone }` or null. Constants: `SUBMISSION_GRACE_PERIOD_SEC = 5`, `LOW_TIME_SEC = 30`, `TEACHER_PACED_BADGE`.
- `web/src/api/clock-store.ts`: one shared ticker (`subscribeToClock`, `readClockNow`). It ticks only while subscribed and catches its snapshot up on the first subscribe. `replaceClockSource` is the test seam.
- `features/game-session/use-clock-now.ts` (`useSyncExternalStore`) and `PhaseTimer.tsx`. Only a real countdown subscribes to the clock.
- The Session Shell header shows `<PhaseTimer timing={state} />` beside the phase pill, for every seat and phase.

Design choices later tickets need:
- **Handle.** The badge is `role="timer"` named "Phase timer". Its class is `clock normal|low|over|paced`.
- **Ticket 04's control bar.** Move or reuse `<PhaseTimer>` there for the instructor. "+1 min" shows when `phaseScreen(...).canExtend && hasCountdown(state)`.
- **Ticket 05 (+1 min).** Writing the reply's state into the cache is enough: the badge reads `phaseEndsAt` from the state on every tick.
- **Test support.** `tests/support/fake-clock.ts` `installFakeClock(iso)` returns `{ advance(seconds), restore() }`. `advance` runs inside `act`. Call `restore()` in `afterEach`. `seatIn(sessionId, role, learner?)` in `session-fixtures.ts` stores a seat, so a test can open `/sessions/:id` directly.
- **Grace window.** `isInGraceWindow` is exported but no view uses it yet. It is for the gameplay views.

Manual check: verify-diabe-teach-web on `dev:prototype` with no `VITE_API_KEY`, run `gs03-20261127`. A learner joined a vapi-created game (round timers of 45 s and 20 s, the rest null) and saw "Teacher-paced" in the pretest. After a vapi advance to `round-1:chain-mapping`, the badge counted 00:42, 00:41 and so on, one change a second with no reload. It took `clock low` under 30 s, then showed "Time's up" (`clock over`). In `round-1:round-summary` (`phaseEndsAt == phaseStartedAt`) there was no timer. A teacher who created a game through Setup saw "Teacher-paced" on the Lobby. The teacher's live countdown was not driven in the browser, because no advance control exists before ticket 04. The screen test covers that seat.

