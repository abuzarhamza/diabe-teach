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

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: an instructor seat in `pretest` sees "Next phase →" labelled for `trial-orientation`; a learner seat sees no bar.
- [x] Screen test: pressing it sends the advance body with the instructor's Capability Token, and the next phase shows from the reply, with no poll needed.
- [x] Screen test: the button is disabled while pending; a 409 shows the message and a fresh state request is recorded.
- [x] Screen test: in `completed`, "Start a new game" links to `/setup`.
- [x] The OpenAPI descriptions are corrected; the contract tests stay green.
- [x] Manual check: with the teacher and a learner in two browser contexts, Next phase moves the learner within about 2 s.

## Comments

**2026-11-27, done.** What was built:
- `session-phase.ts` gained `nextPhase(phase)`, `nextPhaseLabel(phase)` (one label per phase entered: "Start the trial round →", "Start Round 1 →", "Start Round 1 peer review →", "Show Round 1 results →", "Start Round 2 · new board →", "Start Round 2 peer review →", "Show Round 2 results →", "Start the post-test →", "Start the feedback survey →", "Finish the game →"; null from `completed`) and `PhaseScreen.canStartNewGame` (instructor in `completed`).
- New `web/src/domain/phase-actions.ts`: `phaseActionRefusal(error)` → `"moved-on"` (409 `INVALID_PHASE_TRANSITION`, `CONCURRENT_UPDATE_CONFLICT`, `SESSION_ALREADY_COMPLETED`, `PHASE_HAS_NO_TIMER`), `"no-seat"` (any 403) or `"other"`, plus `ALREADY_MOVED_ON`.
- `sessions-api.ts`: `advancePhase(sessionId)` and a private `seatAuth(sessionId)` (also used by `getSessionState`).
- `session-hooks.ts`: `useAdvancePhase(sessionId)`. On success it writes the reply's state through `sessionStateKey`. On "moved-on" it invalidates the state query (an immediate refetch). On "no-seat" it calls `clearSeat`, so the shell shows its existing `NotJoined` screen.
- `InstructorControls.tsx`: `<section aria-label="Game controls" class="bar">` with `<PhaseTimer>`, the next-phase button and an `ErrorBanner alert`. In `completed` it is the `Start a new game` link to `/setup`.
- `SessionShellPage`: the bar is shown when `canAdvance || canEnd || canStartNewGame`. The header timer shows only when there is no bar, so the instructor's timer lives in the bar.
- OpenAPI: `transitionSessionPhase` now says instructor only (403 `FORBIDDEN_ROLE`) and that an `advance` from `completed` is a 200 no-op. `AdjudicationMode` has a "stored, echoed, not enforced" description. That description flows into `src/adapters/inbound/http/request-schemas.generated.ts`, so it was regenerated (one description line, no shape change), unlike the spec's "generated request schemas are untouched".

Design choices later tickets need:
- **Ticket 05 / 06.** Add `useExtendPhase` / `useEndGame` with the same `onSuccess` / `onError` shape as `useAdvancePhase` (or factor a shared helper then). "Every control is disabled while in flight": compute `busy` in `InstructorControls` as the OR of every action's `isPending`, and show whichever action's error is latest in the one `ErrorBanner`.
- **403 clears the seat.** A refused instructor token forgets this tab's seat, so a reload cannot bring back buttons that fail. The poll's own 403 still only shows the ErrorBanner (unchanged).
- **No focus move** on a refusal: the banner is `role="alert"` and focus stays on the button, so the teacher can press again.
- **Test handles.** `region` "Game controls"; the button is named by its label; the 409 sentence is `role="alert"`. `tests/features/game-session/instructor-advance.test.tsx` has a `sent(requests, "METHOD /path")` filter.

Manual check: verify-diabe-teach-web on `dev:prototype` with no `VITE_API_KEY`, run `gs04-20261127`. A teacher created an account, started a game from Setup (Room Code LWTLEJ), and saw the bar "Teacher-paced · Start the trial round →". A learner joined in a second tab and saw no bar. Advancing from the teacher tab changed the teacher's screen after 595 ms (`POST /phase -> 200`, no state GET in between) and the learner's after 1.3 s. That advance was a scripted `button.click()`, so both tabs stayed visible to TanStack's poll; the next one, "Start Round 1 →", was a real mouse click, and the bar showed a live "04:59" countdown. Clicking through every label reached `completed`, where the teacher saw `Start a new game` (`/setup`) and the learner saw neither bar nor link. Evidence and two screenshots are in `.verification/gs04-20261127/instructor-advance/`.

Not met in the browser, covered by screen tests only:
- The 409 and 403 paths: a second tab cannot hold the instructor seat (seats are per tab), so no real race or refused token could be produced.
- The disabled-while-pending state: the advance finishes in about 0.6 s and a synchronous read right after the click comes before React's re-render.
- No BDD feature was run: no backend behaviour changed (only OpenAPI descriptions).

