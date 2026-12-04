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

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: "+1 min" is shown in a timed `round-1:chain-mapping`, and hidden for a null deadline, a round summary and `completed`.
- [x] Screen test: "+1 min" sends `{ seconds: 60 }` with the instructor's token, and the badge shows the new time from the reply; it works on an expired phase ("Time's up" becomes a countdown).
- [x] Screen test: one click on End game only arms it (no request recorded); the second click sends the end call and shows `completed`; the arm can be cancelled.
- [x] Manual check: on a timed round, +1 min moves the deadline on the teacher's screen and on the learner's; End game ends it for both.

## Comments

**2026-11-27, done.** What was built:
- `sessions-api.ts`: `extendPhase(sessionId)` (`POST /phase/extend`, `{ seconds: 60 }`) and `endSession(sessionId)` (`POST /end`, no body), both with the seat's Capability Token.
- `session-hooks.ts`: the advance hook's body became a private `usePhaseAction(sessionId, call)` (reply state into the cache, "moved-on" refetch, 403 clears the seat). `useAdvancePhase`, `useExtendPhase` and `useEndGame` are one line each.
- `phase-actions.ts`: `offersExtend(screen, timing)` = `screen.canExtend && hasCountdown(timing)`; an expired deadline still counts. Unit tests in `web/tests/domain/phase-actions.test.ts`.
- New shared `features/shared/ConfirmButton.tsx` (label, question, confirmLabel, disabled, onConfirm). First click arms it: a `group` named by the question holds the confirm button and `Cancel`. Focus moves to the confirm button on arm and back to the first button on cancel, through a stable ref callback guarded by a "moving focus" ref (no useEffect; `flushSync` is lint-banned by `react/dom-no-flush-sync`).
- `InstructorControls`: `+1 min`, next phase, `End game`. `busy` is any action pending; pressing one action `reset()`s the others, so the one banner shows the latest refusal only. The bar renders when `canAdvance || canEnd`.
- Screen tests: `web/tests/features/game-session/instructor-extend-end.test.tsx` (12 tests).

For ticket 06: use `ConfirmButton` for "Leave game" ("Yes, leave the game" style); a refused leave's 403 can reuse `phaseActionRefusal`.

Manual check: verify-diabe-teach-web on `dev:prototype` with no `VITE_API_KEY`, run `gs05-20261127`. A new teacher started a game from Setup (Building chains 5 min), a learner joined in a second tab. Pretest bar had no `+1 min` (teacher-paced). In Round 1 the bar showed `+1 min`; a click sent `POST /phase/extend -> 200` and the teacher's timer went 04:52 → 05:51 with no state GET first; the learner's showed 05:48 on its next poll. `End game` armed with no `/end` request and focus on `Yes, end the game`; `Cancel` brought `End game` back, focused. Re-armed and confirmed: `POST /end -> 200`, the teacher saw Results and `Start a new game` after 868 ms, the learner saw Results with no timer after 2.2 s. Evidence in `.verification/gs05-20261127/extend-end/`.

Not met in the browser, covered by screen tests only: "+1 min" on an expired phase (Setup's shortest timer is 3 min), the 409 paths, and the disabled-while-pending state.

Noticed: after confirming `End game`, focus returns to a button that is disabled while the call is in flight, so it may land on the page body; the bar is replaced on success anyway.
