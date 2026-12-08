# 02: A learner starts Solo Practice from /login

**What to build:** On `/login`, a third panel "Solo Practice" (a one-line explanation, an optional "Your name" box, "Start Solo Practice") starts a game alone and lands the learner in the trial round.
- **Request.** A pure web domain builder: `mode: "solo"`, `packId: "diabe-teach"`, `adjudicationMode: "peer-instructor"`, all six timer fields `null`, `includeSurvey: false`, `creatorDisplayName` only when the trimmed name is non-empty (validated like the join form's name). Sent **without** an Account Token, even when a teacher is signed in in this browser.
- **Solo seat.** The seat store gains role `solo` with `participantId`, `displayName`, `instructorToken` and `participantToken`; `token` holds the participant token (the state cache key). Loading accepts the solo shape and still refuses unknown ones. Classroom seats are unchanged.
- **Token per action.** The single seat → auth function picks, for a solo seat, the instructor token for phase advance, extend, end and instructor rulings, and the participant token for everything else.
- **Into the trial round.** After create, the web sends one advance (Pre-test → trial round) and opens `/sessions/:id`. If that advance fails, or the tab reloads in `pretest`, the solo screen for `pretest` is a short "Start the trial round →" screen (no Room Code, no roster).
- **Solo shell.** `phaseScreen` and the shell know the `solo` role: the trial round shows the existing orientation view; the control bar is the instructor's Next and End game, with no timer, no "+1 min" and no Leave; the phase pill/heading read as Solo Practice. Later phases may show a placeholder until 03/04.
- **Start button.** Disabled and labelled while creating; a refusal shows the error sentence in the panel and keeps the name.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Pure tests: the solo create body (name trimmed/omitted, timers null, survey off); token choice per action for solo and classroom seats; `phaseScreen` for `solo` in pretest and trial-orientation.
- [ ] Screen test: signed out, Start Solo Practice sends no Authorization on create, saves a solo seat, sends one advance with the instructor token, lands on the trial round.
- [ ] Screen test: with a name, the name is sent; signed in as a teacher, still no Account Token; a refusal shows the sentence and keeps the name.
- [ ] Screen test: solo seat in `pretest` shows "Start the trial round →"; clicking it advances with the instructor token.
- [ ] Screen test: Next in the trial round sends the instructor token; no Leave, no timer.
- [ ] Manual check in real Chrome via verify-diabe-teach-web; all checks no worse.
