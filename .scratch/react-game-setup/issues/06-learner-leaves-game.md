# 06: Learner leaves the game

**What to build:** A learner seat sees "Leave game" in every phase except `completed`.
- It needs a second, confirming click, done in the page. It reuses End game's confirm if 05 has landed, or creates the shared confirm if it hasn't.
- The second click sends the leave call, with no body, using the participant's Capability Token.
- After the reply, this tab's seat is cleared and the learner lands on `/login`, where the Quick Join form is.
- The instructor's roster then shows them "(left)", and the head count drops. The Lobby already renders `leftAt`.
- If the leave fails, a plain error shows and the learner stays in the game.
- Instructor seats never see Leave.

**Blocked by:** 04 (Instructor moves the class to the next phase)

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: a learner seat sees Leave in `pretest` and in a round phase, but not in `completed`; an instructor seat never sees it.
- [x] Screen test: one click only arms it; the second click sends the leave call with the participant's token, clears the seat, and lands on `/login`.
- [x] Screen test: a failed leave shows an error, keeps the seat, and keeps the game screen.
- [x] Manual check: a learner leaves in one browser context, and the teacher's roster shows "(left)" within about 2 s.

## Comments

**2026-11-27, done.** What was built:
- `sessions-api.ts`: `leaveSession(sessionId)` (`POST /leave`, no body, the seat's Capability Token).
- `session-hooks.ts`: `useLeaveGame(sessionId)`. On success it navigates to `/login`, then `clearSeat`s and removes the session's cached queries (`["sessions", id]`). On any error it keeps the seat (no `phaseActionRefusal` handling, unlike the instructor actions): the ticket asks that a failed leave keep the learner in the game, so a 403 here does not show the no-seat screen, which differs from the spec's general 403 rule.
- New `LearnerControls.tsx`: `<section aria-label="Learner controls" class="bar">` with the shared `ConfirmButton` ("Leave game" / "Leave this game?" / "Yes, leave the game"), disabled while pending, and an `ErrorBanner alert` with `LEAVE_FAILED` ("You couldn't leave the game. Please try again."), plus the code in dev.
- `SessionShellPage` renders it when `phaseScreen(...).canLeave` (learner, not `completed`). The learner's timer stays in the header.
- Screen tests: `web/tests/features/game-session/learner-leave.test.tsx` (9 tests).
- The verify-diabe-teach-web SKILL.md route table now describes Leave.

Manual check: verify-diabe-teach-web on `dev:prototype` with no `VITE_API_KEY`, run `gs06-20261127`. A new teacher started a game from Setup (Room Code 5JTZ84); a learner, Asha, joined in a second tab and saw `Leave game` (the teacher did not). The first click armed it with focus on `Yes, leave the game` and sent nothing; the confirm sent `POST /leave -> 200`, and the learner landed on `/login` with the Join form and no seat stored. The teacher's roster showed "Asha (left)" and "0 in the room" 2.9 s after the confirm click. That time includes the click tool's latency, the leave call through netlify dev (about 1 s) and up to one 2 s poll, so it is within the poll's 2 s of the reply. Evidence in `.verification/gs06-20261127/learner-leave/`.

Not met in the browser, covered by screen tests only: the failed-leave path (no way to make the real server refuse a first leave).

Noticed (not changed): the teacher's Lobby also shows the learner line "Keep this tab open. The game screen opens by itself when your teacher starts."
