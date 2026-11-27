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

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: the pack list shows each pack's board facts and the System Pack mark; archived packs are absent.
- [ ] Screen test: `?packId` preselects; the timer defaults are 5 and 4 min; the summary line reflects the choices.
- [ ] Screen test: "Start game" sends exactly the decided body (four explicit `null`s, the chosen seconds or `null`) with the Account Token, and is disabled with no pack and while pending.
- [ ] Screen test: after the 201, the instructor seat is in the seat store and the screen is the Lobby on `/sessions/:id` showing the Room Code, with no extra state request needed before it renders.
- [ ] The session-state fixtures live in the shared test support; the join-session tests use them and still pass.
- [ ] The OpenAPI `createGameSession` description is corrected; the existing contract tests stay green.
- [ ] Manual check (verify-diabe-teach-web, `dev:local` + `dev:prototype`, no `VITE_API_KEY`): start a game from a pack and see its Room Code.
