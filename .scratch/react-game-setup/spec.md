# Spec: Game Setup, the Classroom Game, and the instructor control bar in the React web app

**Status:** ready-for-agent
**Supersedes:** the "What to build" and acceptance criteria of `.scratch/react-web-ui/issues/05-game-setup-and-instructor-controls.md` (that ticket now points here).
**Depends on:** react-web-ui 02 (the polling Session Shell and the Lobby) and 03 (the Pack Library and the packs API module), both done as of `8a6b428`.
**Research:** `.scratch/research/game-setup-api-contract.md` (as of `8a6b428`). It holds the contract details, line references and the contract and code mismatches this spec relies on.
**Decided by the user on 2026-11-27:**
- The test seam is rendered screens over the fake fetch, plus one domain test for the phase timer.
- `study-rct` is left out.
- Setup shows two round timers, and the other four phases are teacher-paced.
- Solo games are left to react-web-ui 13.

## Problem Statement

A teacher who has signed in lands on Game Setup and finds a placeholder that says "Game Setup is coming soon". The Pack Library and Pack Detail send them there with a pack chosen ("Start Game with Pack"), and the trail stops. The teacher cannot start a Classroom Game, so they cannot get a Room Code to give the class. Learners can join a game by Room Code and wait in the Lobby, but no real game exists for them to join unless one is made by hand through the API.

Once a game is running, the teacher has no way to run it from the browser. They cannot:
- move the class to the next phase
- give a phase another minute when the class needs it
- end the game early

Nobody can see how long the current phase has left. A learner who has to go cannot leave the game, so the roster keeps counting them as present.

## Solution

**Game Setup.** Game Setup (`/setup`) becomes a short form, modelled on the approved prototype (`claudPoc/concept-chain/setup.html`):
1. **Pick a topic.** The teacher picks a Curriculum Pack from the live pack list. When they arrive from "Start Game with Pack", that pack is already chosen. Each pack shows its card count, board size and minimum chain length. These come from the pack and cannot be changed here.
2. **How long?** The teacher sets two timers: "Building chains" and "Reviewing chains". Each timer is a number of minutes or "No timer – I'll move them on". Both rounds use the same times. The other phases (pretest, trial orientation, posttest and feedback survey) are always teacher-paced: they stay open until the teacher moves the class on.
3. **Start.** A summary line repeats the choices, and "Start game" creates a Classroom Game with the teacher's Account Token. On success:
   - the app keeps the instructor Capability Token as the instructor's seat for that game
   - the teacher lands on the game screen (`/sessions/:sessionId`), where the Lobby shows the Room Code to give the class

**The instructor control bar.** The game screen gains an instructor control bar with three controls:
- **"Next phase →"**, labelled with the phase it moves to.
- **"+1 min"**. It shows only while the phase has a running deadline.
- **"End game"**. It needs a second click to confirm, so a slip cannot end the class's game.

**The phase timer.** Teacher and learners both see the phase timer. It counts down as `MM:SS` and says "Time's up" once the deadline passes. For a teacher-paced phase it says "Teacher-paced".

**Leaving.** Learners get a "Leave game" control, which also needs a second click. Leaving tells the server, forgets the learner's seat in this tab and returns them to the join screen. The roster then marks them "(left)".

After any control, the screen updates at once from the server's reply. Every other browser in the game catches up on its next poll, within about two seconds.

## User Stories

### Game Setup

1. As a signed-in teacher, I want `/setup` to be a real Game Setup form instead of a "coming soon" note, so that I can start a game for my class.
2. As a teacher, I want to see every pack in the library that is not archived, so that I can pick the topic for today's lesson.
3. As a teacher who chose "Start Game with Pack" on a pack, I want that pack already selected on Game Setup, so that I don't have to find it again.
4. As a teacher, I want each pack to show its title, version, card count, board size (rows × columns) and minimum chain length, so that I know what the class will play with.
5. As a teacher, I want System Packs marked as such, so that I can tell the house packs from my own.
6. As a teacher who arrives with a pack id that is archived or doesn't exist, I want a plain message saying that pack can't be used and a normal pack choice instead, so that I am not stuck.
7. As a teacher with no packs to pick from, I want a message with a link to create one, so that I know what to do next.
8. As a teacher, I want to choose how long learners have to build chains: 3, 4, 5, 8, 10 or 15 minutes, or no timer, so that the round fits my lesson.
9. As a teacher, I want to choose how long learners have to review chains, with the same choices, so that peer review fits my lesson too.
10. As a teacher, I want to be told that both rounds use the same times, so that I'm not surprised in Round 2.
11. As a teacher, I want sensible starting values (5 minutes for building chains, 4 for reviewing), so that I can start quickly without choosing.
12. As a teacher, I want the pretest, orientation, posttest and survey to wait for me, so that the class never jumps ahead before I'm ready.
13. As a teacher, I want a one-line summary of my choices next to "Start game", so that I can check them before I start.
14. As a teacher, I want "Start game" disabled while no pack is chosen, and while the game is being created, so that I can't start an empty game or start twice.
15. As a teacher, I want to land on the game screen as soon as my game is created, so that I can read out the Room Code.
16. As a teacher, I want the app to remember that I am the instructor of this game in this tab, so that the game screen shows my controls, not a learner's.
17. As a teacher whose chosen pack has too few cards for its board, I want to be told how many cards it has and how many the board needs, so that I can fix the pack or pick another.
18. As a teacher whose chosen pack was deleted or archived since the list loaded, I want to be told the pack is no longer available, and the pack list refreshed, so that I can pick again.
19. As a teacher whose Account Token has expired, I want to be sent to sign in with a reason, as on every other teacher screen, so that I can sign in again and carry on.
20. As a teacher who loses the network while starting a game, I want a plain error and my choices kept, so that I can try again.
21. As a teacher using a keyboard or screen reader, I want every Setup control labelled and reachable, with focus moved to any error, so that I can set up a game without a mouse.

### The game screen for the instructor

22. As the instructor, I want a control bar on the game screen in every phase except when the game has ended, so that I can run the game from one place.
23. As the instructor, I want the next-phase button to name where it goes (for example "Start Round 1 →" or "Start Round 2 · new board →"), so that I know what pressing it will do.
24. As the instructor, I want pressing "Next phase" to move me there straight away, without waiting for the next poll, so that the screen keeps up with me.
25. As the instructor, I want my learners' screens to follow within about two seconds of my moving on, so that the class moves as one.
26. As the instructor, I want "+1 min" while the current phase has a running deadline, so that I can give the class a little more time.
27. As the instructor, I want "+1 min" to reopen a phase whose time has just run out, so that I can rescue a class that ran short.
28. As the instructor, I want "+1 min" hidden in teacher-paced phases and in round summaries, so that I'm never offered a control that can't work.
29. As the instructor, I want "End game" to need a second, confirming click, so that a slip of the mouse doesn't end the class's game.
30. As the instructor, I want ending the game to take everyone to the end of the game, so that the class knows it is over.
31. As the instructor, I want the controls disabled while a request is in flight, so that a double click doesn't skip two phases.
32. As the instructor, if a co-teacher's or another tab's change beat mine, I want to be told the game had already moved, and to see the game as it is now, so that I don't act on a stale screen.
33. As the instructor, I want the phase timer in my control bar, so that I can pace the lesson.
34. As the instructor, when the game has ended, I want "Start a new game" instead of the controls, so that I can set up the next one.
35. As the instructor whose seat token the server no longer accepts, I want the same "this tab has no seat" screen a learner sees, so that I'm not left with buttons that fail.

### The phase timer, for everyone

36. As anyone in the game, I want the time left in the current phase shown as minutes and seconds, so that I know how long I have.
37. As anyone in the game, I want the timer to count down every second without reloading, so that it is trustworthy.
38. As anyone in the game, I want the timer to stand out in the last 30 seconds, so that I notice time running out.
39. As anyone in the game, I want "Time's up" once the deadline has passed, so that I know the phase is closed.
40. As a learner, I want to know that a submission made in the last few seconds still counts, so that a slow network doesn't cost me my chain. The 5-second grace window is the server's rule, and the timer helper exposes it for the gameplay views to use.
41. As anyone in a teacher-paced phase, I want the timer to say "Teacher-paced" instead of a countdown, so that I know the teacher will move us on.
42. As anyone in a round summary or after the game has ended, I want no countdown, so that I am not shown a timer that means nothing.
43. As anyone in the game, I want the timer to change at once after a "+1 min", so that I see the extra time.

### Leaving, for learners

44. As a learner, I want a "Leave game" control in every phase until the game has ended, so that I can go if I have to.
45. As a learner, I want leaving to need a second, confirming click, so that I don't leave by accident.
46. As a learner who has left, I want to be taken back to the join screen, and this tab to forget my seat, so that the next person at this computer starts clean.
47. As the instructor, I want a learner who left to show as "(left)" on the roster and drop out of the head count, so that I know who is still playing.
48. As a learner whose leave request fails, I want a plain error and to stay in the game, so that I can try again.

### For the people building the app

49. As a developer, I want every new session call (create, transition phase, extend phase, end, leave) in the sessions API module, with exactly the contract's field names, so that the browser never speaks a dialect of the API.
50. As a developer, I want the timer rules (time left, `MM:SS`, teacher-paced, expired, inside the grace window, has a countdown at all) as plain functions of a deadline and a clock time, so that they are tested without a browser.
51. As a developer, I want one shared once-a-second clock for every timer on the page, read without `useEffect`, so that ADR-0008's rule holds and two timers never disagree.
52. As a developer, I want the session state fixtures shared in the test support folder, so that every future gameplay ticket builds states the same way.
53. As a developer, I want the OpenAPI contract to describe what the server really does, so that the next ticket isn't misled by it.

## Implementation Decisions

### API module (sessions)
- Add five calls beside `joinSession` and `getSessionState`, using the contract's operation names and fields exactly:
  - `createSession`, which is `createGameSession`, `POST /api/v1/sessions`. It sends the Account Token.
  - `transitionPhase`, which is `transitionSessionPhase`, `POST /api/v1/sessions/{sessionId}/phase` with `{ action: "advance" }`. It sends the instructor's Capability Token.
  - `extendPhase`, which is `extendSessionPhase`, `POST /api/v1/sessions/{sessionId}/phase/extend` with `{ seconds: 60 }`. It sends the instructor's Capability Token.
  - `endSession`, which is `endGameSession`, `POST /api/v1/sessions/{sessionId}/end`, with no body. It sends the instructor's Capability Token.
  - `leaveSession`, which is `leaveGameSession`, `POST /api/v1/sessions/{sessionId}/leave`, with no body. It sends the participant's Capability Token.
- Each of the last four reads the tab's seat for that session, as `getSessionState` does. It refuses locally with a 401 `UNAUTHORIZED_TOKEN` when there is no seat, and returns the `state` from the reply.
- **The create request Setup sends** is fixed in shape:
  - `mode: "classroom"`, always. `study-rct` is left out by the user's choice, and solo games belong to react-web-ui 13.
  - `adjudicationMode: "peer-instructor"`, always. The server stores this field but does not read it (research §2.6), and the prototype hard-codes the same value. No picker is shown.
  - `packId`: the chosen pack.
  - `timerConfig` has all six fields:
    - `roundMappingSec` and `roundAdjudicationSec` are the two chosen values, in seconds, or `null` for "No timer".
    - `pretestSec`, `trialOrientationSec`, `posttestSec` and `feedbackSurveySec` are always an explicit `null`. The server gives any field that is left out its default of 15–20 minutes, so leaving them out would not make those phases teacher-paced.
  - No `seed`, no `creatorDisplayName`, and no board size or chain length. The contract has no field for the last two.
- **What a successful create does:**
  - It saves the seat as `{ sessionId, role: "instructor", token: instructorToken, participantId: null, displayName: null, roomCode }` in the existing session seat store.
  - It puts the returned `state` in the session-state query cache, so the game screen opens without a loading flash.
  - It navigates to `/sessions/:sessionId`.
- **Errors are explained in teacher words.** The shared HTTP client already handles a 401 on an Account Token call: it clears the account and sets the sign-in reason.

  | API reply | What the teacher is told | What else happens |
  |---|---|---|
  | 422 `PACK_VALIDATION_FAILED` | how many cards the pack has, from `details.cardCount`, and how many its board needs, from `details.requiredCardCount` | none |
  | 404 `PACK_NOT_FOUND` | the pack is no longer available | the pack list is refreshed |
  | 400 `INVALID_REQUEST_BODY` | a general "couldn't start the game" message | none; it should never happen, because Setup sends a fixed shape |
  | network failure | a plain network error | the form keeps the teacher's choices |

### Hooks (TanStack stays inside the hook files, as `react-login-screen` 06 required)
- The session hooks gain named hooks for these actions: `useCreateClassroomGame`, `useAdvancePhase`, `useExtendPhase`, `useEndGame` and `useLeaveGame`.
- Each phase action writes the reply's `state` into the session-state query, so the acting browser updates at once without waiting for the 2-second poll.
- `useLeaveGame` clears the seat after the reply, then navigates to the join screen (`/login`, where the Quick Join form lives).
- Setup reads packs through the existing `usePackList`. It is not given a new query.

### Domain: phase timer (a new pure module beside `session-phase`)
- Its inputs are `phaseStartedAt`, `phaseEndsAt` (an ISO string or null) and `now` (epoch ms). It has no React, no `fetch` and no clock of its own.
- It answers six questions:
  - **instructor-driven:** `phaseEndsAt === null`
  - **has a countdown:** `phaseEndsAt` is not null and not equal to `phaseStartedAt`. Round summaries and `completed` report `phaseEndsAt == phaseStartedAt` (research §1.6).
  - **seconds left:** rounded up, never negative
  - **expired:** `now > phaseEndsAt`
  - **in the grace window:** expired, and `now ≤ phaseEndsAt + 5 s`. 5 s is the server's `SUBMISSION_GRACE_PERIOD_SEC`, written once as a named constant.
  - **low:** under 30 s left, as in the prototype
- `MM:SS` formatting is also in this module. Minutes are not capped at 59: a 90-minute phase shows `90:00`.
- **Whether "+1 min" shows** is `phaseScreen(phase, "instructor").canExtend` combined with "has a countdown". `session-phase` already hides it for round summaries and `completed`. The timer module adds the teacher-paced case, which the existing comment in `session-phase` defers to it.
- The timer badge's words come from the same module:
  - `MM:SS` while there is time left
  - "Time's up" once expired
  - "Teacher-paced" when instructor-driven
  - nothing at all when there is no countdown

### Clock (an api-layer store, read through `useSyncExternalStore`)
- A once-a-second ticker that every timer on the page subscribes to. It runs only while it has a subscriber. It has no `useEffect`, per ADR-0008 and the web lint rule.
- The store lets tests fake the clock, so the rendered timer can be stepped one second at a time.
- **Clock skew:** the timer compares the server's `phaseEndsAt` with the browser's clock. Correcting for a wrong browser clock is out of scope. The server's own deadline and grace window stay the authority for every submission.

### Game screen (the Session Shell)
- **The instructor** sees:
  - the control bar, holding:
    - the timer badge
    - "Next phase →", labelled with the next phase from the phase sequence in `session-phase`, for example "Start Round 2 · new board →"
    - "+1 min", when the timer module says so
    - "End game", with an in-page two-click confirm. Browser `confirm()` dialogs are not used.
  - "Start a new game" in place of the bar when the game has ended, linking to `/setup`
- **A learner** sees:
  - the timer badge
  - "Leave game", with the same two-click confirm, hidden once the game has ended. The server would still accept a leave in `completed`, but it has no meaning there (research §5).
- **Which controls show** in each phase comes only from `phaseScreen` and the timer module, never from checks written into components.
- **While any action is in flight,** every control is disabled.
- **A 409 reply** (`INVALID_PHASE_TRANSITION`, `CONCURRENT_UPDATE_CONFLICT`, `SESSION_ALREADY_COMPLETED` or `PHASE_HAS_NO_TIMER`) shows "The game had already moved on" and refetches the state.
- **A 403 reply** (`FORBIDDEN_ROLE` or `PARTICIPANT_HAS_LEFT`) shows the existing "this tab has no seat" screen.

### Game Setup screen
- It replaces the placeholder at `/setup` behind the existing `TeacherRoute`.
- Reading `?packId`:
  - If it names a pack in the list that is not archived, that pack is preselected.
  - If it names an archived pack or one not in the list, the screen says so and lets the teacher choose.
  - With no `?packId`, no pack is preselected unless the list has exactly one pack.
- The pack list comes from `listPacks` without archived packs. An archived pack can never be chosen.
- Setup does not remember the last setup between visits.

### Contract alignment (docs only, no behaviour change)
These corrections to `docs/api/openapi.yaml` ship in the first slice that touches the sessions calls:
- `createGameSession`: a solo game starts in `pretest`, not at Round 1. `study-rct` currently behaves like `classroom`.
- `transitionSessionPhase`: only the instructor's Capability Token may call it (403 `FORBIDDEN_ROLE` otherwise). An `advance` from `completed` returns 200 with the state unchanged.
- `AdjudicationMode`: the value is stored and echoed back, but it does not yet change who may adjudicate.

The generated request schemas are untouched, because no request shape changes. The contract-checking tests already in the repo must stay green.

## Testing Decisions

- **A good test here checks only what the teacher or learner can see and what goes over the wire.** It checks the screen's text, controls and focus, and the method, path, headers and body of each request the fake fetch records. It never checks hook internals, query keys or component state. This matches the seam the user chose for `react-login-screen` and `react-pack-editor`, and chose again on 2026-11-27.
- **Rendered screens in jsdom over the fake fetch** (`web/tests/support/`):
  - **Game Setup**, with these cases:
    - the pack list is shown with each pack's board facts
    - `?packId` preselects; an archived or unknown id shows the message
    - the timer choices and their defaults
    - "Start game" sends exactly the decided create body, with the Account Token
    - the instructor seat is saved and the teacher lands on `/sessions/:id` with the Lobby's Room Code showing
    - each refusal is shown in teacher words
    - "Start game" is disabled while no pack is chosen and while the request is pending
  - **Instructor controls**, with these cases:
    - which controls show in each phase, including "+1 min" hidden when teacher-paced and in round summaries
    - each control sends its call with the instructor's Capability Token
    - the screen updates from the reply without waiting for a poll
    - End needs two clicks
    - a 409 shows "already moved on" and refetches
    - "Start a new game" shows after the game ends
  - **Learner Leave**, with these cases:
    - it shows in each phase except `completed`
    - it needs two clicks
    - it sends the participant's Capability Token
    - it clears the seat and lands on `/login`
    - a failed leave keeps the learner in the game
  - **The timer badge**, rendered with the clock store faked: it counts down, goes low, says "Time's up", says "Teacher-paced", and is absent in a round summary.
- **One domain test for the phase timer:** null deadline, no countdown, seconds left (with rounding), expiry, the grace window edges (exactly 5 s), low, and `MM:SS` (including over 59 minutes). Prior art is `web/tests/domain/session-phase.test.ts`.
- **Shared fixtures:** the session state builders now local to the join-session test move to the test support folder, beside `pack-fixtures`, and the join-session test is changed to use them. Prior art is `pack-fixtures.ts` (`signInTeacher`, `packListReply`).
- **The live check** is a new feature in `verify-diabe-teach-web`, added through `maintain-verification-skill`, run against `dev:local` plus `dev:prototype`, with no `VITE_API_KEY`. The steps:
  1. The teacher signs in, starts a game from a pack, and reads the Room Code.
  2. A second browser context joins with that code.
  3. The teacher presses Next phase, and the learner's view follows within about 2 s.
  4. The teacher presses "+1 min" on a timed round, and the deadline moves.
  5. The learner leaves, and the roster shows "(left)".
  6. The teacher ends the game.
- **No new backend tests,** since the contract change is descriptive only. Checks run one at a time, as `decision-one-agent-at-a-time` requires.

## Out of Scope

- **The views for each phase.** Assessment, orientation, chain mapping, adjudication, round summary, survey and results are tickets 06–12. The game screen keeps showing the existing "coming soon" view for those phases, now with the control bar and timer above it.
- **Solo games** and the one-token solo seat: ticket 13.
- **`study-rct`,** and pickers for game mode and adjudication mode.
- **Choices with no API field:** the board size, the minimum chain length, the board preview, Shuffle and `seed`.
- **`creatorDisplayName`** for classroom games. The server stores it nowhere visible.
- **Showing the chosen durations in the Lobby.** The public state has no `timerConfig`.
- **Remembering the last setup.**
- **"Reset session"** from the prototype. End game takes its place.
- **Jumping to a named phase** (`action: "jump"`).
- **Correcting a wrong browser clock.**
- **Server changes** of any kind, including a timer field in the public state, behaviour for `study-rct`, and enforcing the adjudication mode.

## Further Notes

- The research note found six places where the contract and the code disagree. Three are corrected under Contract alignment. The other three are recorded here and not acted on:
  - the public state has no timer settings
  - `adjudicationMode` is not enforced
  - `study-rct` behaves exactly like `classroom`
- The 24-hour maximum for a phase timer is still waiting for the user's confirmation (wiki, `decision-timed-or-instructor-driven-phases`). Setup offers at most 15 minutes, so this spec doesn't depend on it.
- The umbrella spec `.scratch/react-web-ui/spec.md` has an open question (b) on `study-rct`. It is answered by this spec: on 2026-11-27 the user chose to leave it out.
- Two Pack Library gaps from 2026-11-27 touch this flow but stay separate tickets (wiki `environment-backlog`): an archived pack's detail page still offers "Start Game with Pack", and packs with the same title get identically named controls. Setup copes with the first by refusing an archived `?packId`.
