# Solo Practice: a learner plays a whole game alone (react-web-ui 13)

**Status:** ready-for-agent

Research: `.scratch/research/solo-practice-api-contract.md` (as of `520fc6b`). Umbrella: `.scratch/react-web-ui/spec.md`, open question (c), now settled. Built on `feat/react-bug-batch` (PR #18).

## Problem Statement

A learner who wants to practise clinical concept-chaining on their own cannot. Every game in the web app needs a signed-in teacher to set it up in Game Setup, share a Room Code and move the class through the phases. The API already supports a **Solo Practice** Game Session (no Account Token, the creator is auto-joined, the reply carries both an instructor and a participant Capability Token), but the web never offers it: starting a game always sends the teacher's Account Token (a signed-out learner gets "Sign in to continue."), a browser tab keeps only one token per game, and every game screen is drawn either for a learner or for a teacher, never for one person who is both.

## Solution

On `/login`, beside "Join your class game", a **Solo Practice** panel lets anyone start a game alone: an optional name box and a "Start Solo Practice" button. It creates a Solo Practice Game Session with the built-in pack (`diabe-teach`), every phase self-paced, and no feedback survey, then opens the game. The tab keeps both of the game's tokens as one **solo seat**. The game screens draw a **solo view**: the learner's own screens (the board to build chains, My chains, the round summary, Results) plus the phase controls (Next, End game) that a teacher would have.

The solo player moves through the game themselves:

- The Pre-test phase is passed by itself: right after the game is created the web moves it to the trial round, where How to play, the worked examples and the practice board are shown.
- In each round they build chains, then in review they rule on each of their own chains (Approve / Not approved, with optional feedback) — the same Instructor Final Ruling a teacher gives — because only ruled chains score.
- The round summary shows their standings; after Round 2 the game ends straight into their Results (the Post-test and the survey are passed by themselves).
- Results shows their own report without "class average" columns.

The server stops anyone else from joining a Solo Practice game with its Room Code.

## User Stories

1. As a learner, I want a Solo Practice option on the sign-in page, so that I can play without a teacher or a class.
2. As a learner, I want to start Solo Practice without signing in or creating an account, so that practising stays anonymous (ADR-0007).
3. As a learner, I want to type my name before starting if I wish, so that my screens greet me by name.
4. As a learner who leaves the name blank, I want the game to call me "Player", so that I don't have to think about it.
5. As a learner, I want a name that is too long or only spaces handled the same way the class join form handles it, so that the rules are consistent.
6. As a learner, I want Solo Practice to use the built-in Diabe-teach pack, so that I can start with one click.
7. As a learner, I want the start button disabled and labelled while the game is being created, so that I don't start two games.
8. As a learner, I want a clear message if the game could not be started (network, server error), with the form still filled, so that I can try again.
9. As a learner, I want to land straight in the trial round, not a Lobby with a Room Code, so that I'm not asked to wait for classmates who aren't coming.
10. As a learner, I want a "Start the trial round" button if moving past the Pre-test failed, so that a hiccup doesn't strand me in the Lobby.
11. As a learner in the trial round, I want How to play, the worked examples and the practice board, so that I learn the rules before Round 1.
12. As a learner, I want a Next button that moves me to Round 1, so that I start when I'm ready.
13. As a learner, I want every phase to wait for me (no timers), so that I practise at my own pace.
14. As a learner in a round, I want the board to build and submit chains exactly as a class learner does, so that practice feels like the real game.
15. As a learner, I want My chains listed with tracing, so that I can see what I've built.
16. As a learner, I want a Next button to move from building chains to reviewing them, so that I decide when I'm done building.
17. As a learner in review, I want each of my chains shown with Approve / Not approved and an optional feedback box, so that I judge my own work like a teacher would.
18. As a learner, I want to be told that only chains I approve score, so that I understand why ruling matters.
19. As a learner, I want my ruling to lock the chain and show "You ruled: Approved/Not approved" with my feedback, so that I see it was recorded.
20. As a learner, I want no peer-vote controls in solo, so that I'm not offered an action the server refuses (no voting on your own chain).
21. As a learner, I want to move on to the round summary even with chains left unruled, so that I'm never blocked — those chains simply don't score.
22. As a learner, I want the round summary to show my standing and chains, so that I see how I did that round.
23. As a learner, I want a Next button from Round 1's summary to Round 2 with a new board, so that I play the second round.
24. As a learner, I want Round 2's summary to end the game straight into my Results, so that there's no Post-test or survey screen I can't use.
25. As a learner, I want my Results to show my topics crossed and keywords never used, so that I learn what I skipped.
26. As a learner, I want my Results without "class average" columns, so that I'm not shown my own numbers twice as a "class".
27. As a learner, I want the test sections of my Results to say they weren't taken, as in class games without tests, so that nothing looks broken.
28. As a learner at Results, I want a "Practise again" action that returns to Solo Practice on `/login`, so that I can play another game (not the teacher's Game Setup).
29. As a learner, I want an "End game" action at any phase, with a confirmation worded for one player ("End your practice game?"), so that I can stop early and see my Results.
30. As a learner, I want no "Leave game" button in solo, so that I don't empty my own game by mistake.
31. As a learner who reloads the tab, I want to stay in my game, so that a refresh doesn't lose my progress.
32. As a learner whose seat is gone (a new tab, cleared storage), I want the usual "this game isn't open in this tab" message and a way back to `/login`, so that I'm not stuck.
33. As a learner, I want the page title and phase pill to read as Solo Practice, so that I know which kind of game I'm in.
34. As a teacher, I want classroom games unchanged, so that Solo Practice never affects my class.
35. As a class learner, I want a Room Code that belongs to a Solo Practice game refused with a clear sentence, so that I don't drop into a stranger's practice.
36. As a solo learner, I want nobody else able to join my game, so that my practice and my Results stay mine.
37. As an API client author, I want the contract to say joining a Solo Practice game is refused and with which code, so that clients can explain it.
38. As a screen-reader user, I want the Solo Practice panel to be a labelled form, and the ruling controls to name the chain they rule, so that I can play by keyboard and voice.
39. As a developer, I want the solo seat stored in the same seat store with a distinct role, so that classroom seats and the cache key stay as they are.
40. As a developer, I want each API call to pick the right token for a solo seat in one place, so that no screen has to know about two tokens.

## Implementation Decisions

- **API: refuse joining a Solo Practice game.** The join use case refuses a session whose mode is `solo` with **409 `SOLO_SESSION_NOT_JOINABLE`** (a new domain error and `ApiErrorCode`), before any participant is added. The contract documents it on `joinGameSession`; the Bruno collection and api-docs follow. No other server change: solo needs no new route.
- **Solo request.** A web domain builder makes the create body: `mode: "solo"`, `packId: "diabe-teach"`, `adjudicationMode: "peer-instructor"` (stored, ignored by the server), all six timer fields `null` (self-paced), `includeSurvey: false`, and `creatorDisplayName` only when the trimmed name is non-empty (validated like the join form's name). Sent **without** an Account Token, even when a teacher is signed in in this browser (a stale token must not 401 and sign them out).
- **Solo seat.** The seat store gains a third role, `solo`, with `participantId`, `displayName` and both tokens (`instructorToken`, `participantToken`); `token` holds the participant token, so the state cache key stays one token. Loading from storage keeps refusing unknown shapes, and accepts the solo shape. Classroom seats are unchanged.
- **Token per call.** The single place that turns a seat into auth chooses the token per action for a solo seat: the instructor token for phase advance, extend, end and instructor rulings; the participant token for chains, standings, analytics, survey and state. Callers keep passing the session id; the action kind decides.
- **Phase screens.** `phaseScreen` and the shell's view switch learn the `solo` role:
  - `pretest`: right after create the web sends one advance; the solo Lobby, if shown (advance failed or a reload before it), is a short "Start the trial round →" screen without Room Code or roster.
  - `trial-orientation`: the existing role-free view.
  - `round-N:chain-mapping`: the learner's chain builder.
  - `round-N:peer-adjudication`: a **solo review** view: the player's own chains, each with the teacher's ruling form (reuse the teacher review panel's ruling part, without the peer-vote tally), the "only approved chains score" note, and rulings shown when locked.
  - `round-N:round-summary`: the learner summary.
  - `posttest` / `feedback-survey`: never shown in normal play (the next-action rule ends the game from Round 2's summary because `includeSurvey` is false); if reached, Next moves on.
  - `completed`: the learner's Results with class-average columns and "class" wording hidden for `mode: "solo"`.
- **Controls.** A solo seat gets the instructor control bar (Next with the existing labels, End game) with no timer and no "+1 min" (self-paced), End game's confirm worded for one player, no Leave, and at `completed` "Practise again" linking to `/login` instead of "Start a new game".
- **Login page.** A third panel, "Solo Practice", with a one-line explanation, an optional "Your name" box and "Start Solo Practice". On success the seat is saved and the app navigates to `/sessions/:id`; on failure the panel shows the refusal sentence and keeps the name.
- **Join form.** The class join form shows a sentence for `SOLO_SESSION_NOT_JOINABLE` ("That code belongs to someone's Solo Practice game. Check the code with your teacher.").
- **Rules:** ADR-0008 (no `useEffect`, no `flushSync`, TanStack Query only in `*-hooks.ts`); domain logic in pure web domain modules; ADR-0007 (solo is anonymous).

## Testing Decisions

- A good test drives external behaviour only: a rendered screen in jsdom over the fake fetch (which fails any unmatched request), asserting what the user sees by role and name and which requests were sent with which token; or an HTTP handler test asserting the response; or a pure domain test. No assertions on hooks or component internals.
- **API:** handler/use-case test: joining a solo game by its Room Code → 409 `SOLO_SESSION_NOT_JOINABLE` and the roster unchanged; joining a classroom game unchanged. BDD: one step in `solo-session-journey` asserts the refusal; that feature alone passes on `dev:local`. Contract, generated-schema and Bruno-drift tests stay green.
- **Pure domain:** the solo create body (name trimmed/omitted, timers null, survey off); the seat role → token choice per action; `phaseScreen` for the solo role; the next action from Round 2's summary for a solo game.
- **Rendered screens** (prior art: login, join, lobby, chain-mapping, teacher review, round summary and Results screen tests; `sessionScreenReplies(phase, role)`, extended for `solo`; the session fixtures' `createReply` gains participant fields):
  - `/login`: Start Solo Practice signed out sends no Account Token, saves a solo seat, advances once, lands on the trial round; with a name, the name is sent; a refusal shows the sentence and keeps the name; signed in, still no Account Token.
  - Solo session screens: chain building sends the participant token; Next sends the instructor token; the solo review rules a chain with the instructor token and shows the lock; no vote controls; Round 2's summary Next ends the game; Results hides class averages; End game confirm wording; no Leave; "Practise again".
  - Join form: the solo refusal sentence.
- **Checks** one at a time: typecheck, typecheck:web, vitest (`--no-file-parallelism`), lint (29), lint:web, lint:boundaries (6), build:web.
- **Afterwards:** a `maintain-verification-skill` pass on `verify-diabe-teach-web` adding a `solo-practice` feature (a whole solo game in one real-Chrome tab, and a second tab refused when joining by the Room Code), and a full verify run in real Chrome.

## Out of Scope

- A pack picker for Solo Practice (always the built-in pack for now).
- Solo Practice from Game Setup for signed-in teachers.
- Timers in solo; the feedback survey in solo; Pre-test/Post-test screens (ticket 06 stays dropped).
- AI adjudication (`ai-evaluate`) or any automatic ruling.
- Recovering a lost solo seat in a new tab (no rejoin with both tokens).
- Server-side skipping of phases for solo or for `includeSurvey: false` (the web passes them).
- Study RCT mode.

## Further Notes

- Decisions by the user on 2026-12-07/08: built-in pack only; both tokens with a dedicated solo view; Pre-test/Post-test passed automatically; the player rules on their own chains; no survey; self-paced; refuse joining a solo game on the server; an optional name.
- Research mismatches not fixed here: `packId`'s unreachable default; `includeSurvey: false` doesn't skip the survey on the server; `creatorDisplayName`'s default "Player" is undocumented (document it with the join change); `adjudicationMode` stored but ignored.
