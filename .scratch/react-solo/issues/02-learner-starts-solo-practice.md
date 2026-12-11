# 02: A learner starts Solo Practice from /login

**What to build:** On `/login`, a third panel "Solo Practice" (a one-line explanation, an optional "Your name" box, "Start Solo Practice") starts a game alone and lands the learner in the trial round.
- **Request.** A pure web domain builder: `mode: "solo"`, `packId: "diabe-teach"`, `adjudicationMode: "peer-instructor"`, all six timer fields `null`, `includeSurvey: false`, `creatorDisplayName` only when the trimmed name is non-empty (validated like the join form's name). Sent **without** an Account Token, even when a teacher is signed in in this browser.
- **Solo seat.** The seat store gains role `solo` with `participantId`, `displayName`, `instructorToken` and `participantToken`; `token` holds the participant token (the state cache key). Loading accepts the solo shape and still refuses unknown ones. Classroom seats are unchanged.
- **Token per action.** The single seat → auth function picks, for a solo seat, the instructor token for phase advance, extend, end and instructor rulings, and the participant token for everything else.
- **Into the trial round.** After create, the web sends one advance (Pre-test → trial round) and opens `/sessions/:id`. If that advance fails, or the tab reloads in `pretest`, the solo screen for `pretest` is a short "Start the trial round →" screen (no Room Code, no roster).
- **Solo shell.** `phaseScreen` and the shell know the `solo` role: the trial round shows the existing orientation view; the control bar is the instructor's Next and End game, with no timer, no "+1 min" and no Leave; the phase pill/heading read as Solo Practice. Later phases may show a placeholder until 03/04.
- **Start button.** Disabled and labelled while creating; a refusal shows the error sentence in the panel and keeps the name.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] Pure tests: the solo create body (name trimmed/omitted, timers null, survey off); token choice per action for solo and classroom seats; `phaseScreen` for `solo` in pretest and trial-orientation.
- [x] Screen test: signed out, Start Solo Practice sends no Authorization on create, saves a solo seat, sends one advance with the instructor token, lands on the trial round.
- [x] Screen test: with a name, the name is sent; signed in as a teacher, still no Account Token; a refusal shows the sentence and keeps the name.
- [x] Screen test: solo seat in `pretest` shows "Start the trial round →"; clicking it advances with the instructor token.
- [x] Screen test: Next in the trial round sends the instructor token; no Leave, no timer.
- [x] Manual check in real Chrome via verify-diabe-teach-web; all checks no worse.

## Comments

**Built (2026-12-10).**
- **Domain.** `solo-practice.ts`: `soloPracticeRequest(name)` (mode `solo`, `diabe-teach`, `peer-instructor`, six timers `null`, `includeSurvey: false`, `creatorDisplayName` only when the trimmed name is non-empty) and `soloRefusalSentence` (network sentence, else "Couldn't start Solo Practice. Try again."). `seat-token.ts`: `SeatAction` + `seatToken(seat, action)`: a solo seat sends the instructor token for `advance`/`extend`/`end`/`instructor-ruling`, the participant token for `read`/`submit-chain`/`peer-vote`/`leave`/`survey`; a classroom seat always sends its one token. `session-phase.ts`: `SessionRole` gains `solo`; `PhaseScreen` gains `showsTimer` (false only for solo); solo screens are titled "Solo Practice · <phase title>" ("Solo Practice · Getting started" in Pre-test, view `solo-start`), with Next and End game, no +1 min, no Leave, no "Start a new game".
- **Seat store.** `SessionSeat = ClassroomSeat | SoloSeat`; the solo seat stores `instructorToken` and `participantToken`, and `token` = the participant token (the cache key). Loading refuses a solo shape without both tokens or a participantId, and any unknown role, as before.
- **API.** `seatAuth(sessionId, action)` goes through `seatToken`; `adjudicateChain` picks `instructor-ruling` or `peer-vote` from the request's action. `createSoloSession` sends no `auth` at all (a signed-in teacher's Account Token is never sent, so a stale one cannot sign them out) and saves the solo seat named as the server named the player (`state.participants`).
- **Screens.** `SoloPracticeForm` (form "Solo Practice", optional "Your name" with the join form's 40-character limit, "Start Solo Practice" / "Starting Solo Practice…" disabled while pending, refusal sentence in its `ErrorBanner`, name kept) is a third panel on `/login`. `useStartSoloPractice` creates, then sends one advance; a failed advance is swallowed so the game still opens, on `SoloStartView` ("Your Solo Practice game is ready", no Room Code or roster; the control bar's "Start the trial round →" advances). The shell routes a solo seat through `SoloPhaseView`: `solo-start`, `orientation`, and `ComingSoonView` for every later phase. The timer is hidden in the header and the control bar via `screen.showsTimer`.

**For tickets 03/04.** Add the solo views in `SoloPhaseView` (`SessionShellPage.tsx`); tokens already follow the action, so chain submit and rulings need no API change. End game's confirm still reads "End the game for everyone?" and `canStartNewGame` is false for solo (no "Practise again" yet): both are ticket 04. The trial round's How to play still says "classmates' chains. Your teacher has the final say." for solo (`HowToPlayPanel`), worth rewording in 03. Test support: `seatIn(id, "solo", learner)` / `soloSeatIn`, `soloCreateReply`, `SOLO_STATE`, `SOLO_TOKENS`, and `sessionScreenReplies(phase, "solo")` (solo state; no pinned pack in Pre-test).

**Red → green cycles.**
1. `solo-practice.test.ts` "starts a self-paced Solo Practice game…" → red (module missing); green with `soloPracticeRequest`.
2. "leaves creatorDisplayName out for \"\"/\"   \"" → passed at once (I wrote the omission in cycle 1); proved by always sending the name: both failed; restored.
3. `seat-token.test.ts` (solo instructor/participant actions, classroom seats) → red (module missing); green with `seatToken`.
4. `session-phase.test.ts` "Solo Practice seat" (Pre-test, trial round, timer still shown for the other roles) → red `expected { title: 'Pre-test', … } to strictly equal …`; green with `soloPhaseScreen` and `showsTimer`.
5. `solo-practice-start.test.tsx` "signed out, creates the game with no Authorization, saves a solo seat, advances once with the instructor token…" → red `Unable to find … role "form" and name "Solo Practice"`; green with the seat store's solo shape, `seatAuth` per action, `createSoloSession`, `useStartSoloPractice`, the form, the login panel and the shell's solo views.
6. "sends the trimmed name" and 7. "signed in as a teacher, still sends no Account Token" → passed at once; proved by sending "" (6 failed) and by adding `auth: accountAuth()` to `createSoloSession` (`expected 'Bearer account.header.signature' to be undefined`); restored.
8. "says the game couldn't start…, keeps the name" → red (no sentence); green with `soloRefusalSentence` in the form.
9. "disables the button and says it is starting" → red (no "Starting Solo Practice…" button); green with the pending label.
10. `solo-session-shell.test.tsx` (Pre-test start screen + advance with the instructor token; trial-round Next with the instructor token, no Leave/timer/+1 min; failed advance still opens the start screen) → passed at once (built in cycle 5); proved by four breaks, each restored: Lobby for `solo-start` (2 failed), solo always sending the participant token (2 failed), `showsTimer: true` (1 failed), not catching the failed advance (1 failed).

**Checks.** typecheck, typecheck:web, vitest `--no-file-parallelism` (115 files, 1667 tests), lint (29, baseline), lint:web, lint:boundaries (6, baseline), build:web: all pass. No server change, so no BDD run.

**Manual check** (run `verify-solo02-start`, dev:prototype, real Chrome, started signed out): typed "  Asha " in Solo Practice and clicked Start: `POST /api/v1/sessions -> 201`, `POST …/phase -> 200`, landed on `/sessions/<id>` with pill "Solo Practice · Trial round", How to play / Worked examples / Practice board, controls "Start Round 1 →" and "End game", no timer, no Leave, no room code on screen; stored seat role `solo`, name "Asha", both tokens, `token` = participant token. A reload kept the game. "Start Round 1 →" → `POST …/phase -> 200` (the server takes only the instructor token there) and the Round 1 placeholder.

