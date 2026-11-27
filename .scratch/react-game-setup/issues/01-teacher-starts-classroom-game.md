# 01: Teacher starts a Classroom Game from Game Setup

**What to build:** A signed-in teacher opens `/setup` and finds a real Game Setup form in place of the "coming soon" note, in three steps:
1. **Pick a topic:** the non-archived packs from the live list. Each pack shows its title, version, card count, board size (rows × cols) and minimum chain length, and System Packs are marked. `?packId` preselects that pack. With no `?packId`, a pack is preselected only when the list has exactly one.
2. **How long?:** "Building chains" and "Reviewing chains". Each offers 3, 4, 5, 8, 10 or 15 min, or "No timer – I'll move them on", and defaults to 5 and 4 min. A note says both rounds use the same times.
3. **Start:** a one-line summary of the choices, and "Start game", which is disabled while no pack is chosen or while the request is in flight.

"Start game" creates the game with the teacher's Account Token, using a fixed body:
- `mode: "classroom"`
- `adjudicationMode: "peer-instructor"`
- `packId`
- `timerConfig` with all six fields. The two round fields carry the chosen seconds, or `null` for "No timer". `pretestSec`, `trialOrientationSec`, `posttestSec` and `feedbackSurveySec` are sent as an explicit `null`.

On a 201:
- the instructor seat is saved: role instructor, `instructorToken`, `participantId: null`, the room code
- the reply's state goes into the session-state cache
- the teacher lands on `/sessions/:sessionId`, and the Lobby shows the Room Code

This is a prefactor too: the session-state builders local to the join-session test move to the shared test support, and that test uses them. The `createGameSession` description in `docs/api/openapi.yaml` is corrected: a solo game starts in `pretest`, and `study-rct` behaves like `classroom`.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: the pack list shows each pack's board facts and the System Pack mark; archived packs are absent.
- [x] Screen test: `?packId` preselects; the timer defaults are 5 and 4 min; the summary line reflects the choices.
- [x] Screen test: "Start game" sends exactly the decided body (four explicit `null`s, the chosen seconds or `null`) with the Account Token, and is disabled with no pack and while pending.
- [x] Screen test: after the 201, the instructor seat is in the seat store and the screen is the Lobby on `/sessions/:id` showing the Room Code, with no extra state request needed before it renders.
- [x] The session-state fixtures live in the shared test support; the join-session tests use them and still pass.
- [x] The OpenAPI `createGameSession` description is corrected; the existing contract tests stay green.
- [x] Manual check (verify-diabe-teach-web, `dev:local` + `dev:prototype`, no `VITE_API_KEY`): start a game from a pack and see its Room Code.

## Comments

**2026-11-27, done.** What was built:
- `/setup` is the real Game Setup form (`GameSetupPage.tsx`). Its pure rules are in the new `web/src/domain/game-setup.ts`: `playablePacks`, `preselectedPackId`, `packSetupFacts`, `setupSummary`, `ROUND_TIMER_MINUTES`, `DEFAULT_ROUND_TIMERS` and `classroomGameRequest` (the fixed create body).
- `createSession(request)` is in `sessions-api.ts`. It sends the Account Token and saves the instructor seat.
- `useCreateClassroomGame` is in `session-hooks.ts`. It writes the reply's state into the cache under the shared `sessionStateKey(sessionId, token)`, then the page navigates.

Design choices later tickets need:
- **`accountAuth()`.** It now lives in `http-client.ts`, and `packs-api.ts` uses it too. Use it for any Account Token call.
- **`sessionStateKey`.** It is private to `session-hooks.ts`. Phase actions (tickets 04 and 05) should write their reply's `state` through it with `setQueryData`.
- **Shared fixtures.** `web/tests/support/session-fixtures.ts` holds `sessionState`, `stateReply`, `joinReply`, `createReply`, `asha`, `bilal`, `SEATS_KEY` and `storedSeats`. `sessionState` and `stateReply` take an `overrides` argument (`phaseEndsAt`, `phaseStartedAt`, `activeRoundNumber`, `packId`, `packVersion`) for the timer tickets.
- **Screen handles.** The topics are a `radiogroup` named "Pick a topic". Each radio is named by the pack title only (`aria-labelledby`), and its facts are the description. The timers are comboboxes named "Building chains" and "Reviewing chains". The submit button is "Start game". `create.error` already goes to an `ErrorBanner` under the button, with no teacher wording yet: ticket 02 adds that.
- **`?packId` refusals.** An unknown or archived `?packId` currently just preselects nothing, with no message. Ticket 02 adds the message.
- **Changed tests.** The page gained a "Game setup" heading, which the account tests look for. Two `teacher-guard` tests now count only `GET /accounts/me` requests, because Setup also reads `GET /packs`, which needs no token.

Manual check: verify-diabe-teach-web on `dev:prototype` with no `VITE_API_KEY`, run `gs01-20261127T164540`. The teacher signed in, and the only pack (`diabe-teach`) was preselected. "Start game" sent `POST /api/v1/sessions -> 201`, and the Lobby showed Room Code UTUYYA with no state GET before it rendered. The seat had role instructor and `participantId` null. As a second view, an API join with UTUYYA gave state `pretest`, `classroom`, `phaseEndsAt: null`, and the teacher's roster showed the joiner on the next poll. The verify skill's `/setup` row and `pack-library` start-game step were updated. The full live feature from the spec is still to be added through `maintain-verification-skill`.

Noticed, not fixed:
- **Lobby wording.** On the instructor's Lobby, "Waiting for classmates to join…" still shows with one learner in the room. That is LobbyView's `roster.length <= 1` rule, written for a learner seat.
- **Section names.** In Chrome, the step sections' accessible names include the step number ("3 Start"), even though the number is `aria-hidden`.
