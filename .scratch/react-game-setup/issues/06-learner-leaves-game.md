# 06: Learner leaves the game

**What to build:** A learner seat sees "Leave game" in every phase except `completed`.
- It needs a second, confirming click, done in the page. It reuses End game's confirm if 05 has landed, or creates the shared confirm if it hasn't.
- The second click sends the leave call, with no body, using the participant's Capability Token.
- After the reply, this tab's seat is cleared and the learner lands on `/login`, where the Quick Join form is.
- The instructor's roster then shows them "(left)", and the head count drops. The Lobby already renders `leftAt`.
- If the leave fails, a plain error shows and the learner stays in the game.
- Instructor seats never see Leave.

**Blocked by:** 04 (Instructor moves the class to the next phase)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: a learner seat sees Leave in `pretest` and in a round phase, but not in `completed`; an instructor seat never sees it.
- [ ] Screen test: one click only arms it; the second click sends the leave call with the participant's token, clears the seat, and lands on `/login`.
- [ ] Screen test: a failed leave shows an error, keeps the seat, and keeps the game screen.
- [ ] Manual check: a learner leaves in one browser context, and the teacher's roster shows "(left)" within about 2 s.
