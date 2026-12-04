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

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: "submissions open" holds before the deadline, at exactly +5 s and for a null deadline, and does not hold at +5.001 s.
- [x] Screen test with the faked clock: Submit is usable at 4 s past the deadline; at 6 s the builder is disabled with the closed message; a later state with an extended `phaseEndsAt` reopens it.
- [x] Screen test: each refusal shows its message, focus is on the banner, and the draft (path and story) survives.
- [x] Screen test: a 403 `FORBIDDEN_ROLE` shows the no-seat screen.

## Comments

**Built (2026-11-27).** Domain: `phase-timer.ts` `submissionsOpen(timing, now)` (teacher-paced, or not expired, or in the grace window); `chain-path.ts` `chainRefusalSentence(error)` (the ticket's table; `CHAIN_TOPOLOGY_INVALID` gives `details.reason`, else the server message; any other code its own message), `CHAIN_NETWORK_ERROR_SENTENCE` ("Can't reach the game. Check your connection, then try again." — a learner sentence, not the dev "Start it with npm run dev:local" one) and `isSeatRefused` (only 403 `FORBIDDEN_ROLE`; `PARTICIPANT_HAS_LEFT` keeps the seat and shows "You've left this game."). Hook: `useSubmitChain` `onError` clears the seat on `isSeatRefused`, so the Session Shell shows "You haven't joined this game". View: `ChainBuilder` gets `timing` (the state) and reads `useClockNow()`; when closed, `ChainBoard` gets no `onPress` (read-only), the story, link inputs, Submit, Undo and Clear are disabled, and the hint note shows the closed sentence. The draft is never cleared by closing (the view is keyed by phase/round only, so an extended `phaseEndsAt` reopens the same draft). Refusals render in an `ErrorBanner alert` under the hint; `mutate`'s `onError` focuses it.

**For later tickets.** `chain-board.test.tsx` and `submit-chain.test.tsx` now set `phaseEndsAt: null` on their round states: the fixture's default deadline (2026-11-27T09:15Z) is in the past for the real clock, which would close the builder. Any new chain-mapping screen test should do the same or install the fake clock. Tests: `web/tests/features/game-session/round-closing.test.tsx`.

**Manual check.** Run `cm04-closing` (dev:prototype, no `VITE_API_KEY`): classroom game with `roundMappingSec: 75` via `vapi`, Asha joined in Chrome. Past the deadline + grace: timer "Time's up", 0 enabled tiles, story and Submit disabled, closed sentence shown. `+1 min` via `vapi` → reopened about 0.4 s later. A chain submitted → 201 and listed. A second chain submitted 2.5 s after "Time's up" → 201 (grace window), then the builder closed. Not driven in the browser: a real server refusal (the closed UI and the local duplicate check stop the learner first); the screen tests cover each refusal. Evidence in `.verification/cm04-closing/round-closing/`.

