# 01: Nobody can join someone's Solo Practice game

**What to build:** A class learner who types the Room Code of a Solo Practice game is refused, and is told why.
- **API.** The join use case refuses a Game Session whose mode is `solo` with **409 `SOLO_SESSION_NOT_JOINABLE`** (a new domain error and `ApiErrorCode`), before any participant is added. Classroom joins are unchanged.
- **Contract.** `joinGameSession` documents the new 409; `ApiErrorCode` lists the code; `CreateSessionRequest.creatorDisplayName` documents its server default "Player". Regenerate request schemas if descriptions flow in; update the Bruno collection and api-docs; bump any hard-coded error/route counts the tests keep.
- **Web.** The class join form ("Join your class game" on `/login`) shows "That code belongs to someone's Solo Practice game. Check the code with your teacher." for that code, the same way it shows its other refusals.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] Use-case/handler test: joining a solo game by its Room Code → 409 `SOLO_SESSION_NOT_JOINABLE`, roster unchanged.
- [x] Test: joining a classroom game still works.
- [x] BDD: a step in `solo-session-journey` asserts the refusal; that feature alone passes on `dev:local`.
- [x] Screen test: the join form shows the solo sentence for that code.
- [x] Contract, generated-schema and Bruno-drift tests green; all checks no worse.

## Comments

**Built (2026-12-10).**
- **API.** `SoloSessionNotJoinableError` (409 `SOLO_SESSION_NOT_JOINABLE`, message names the room code, `details { roomCode }`), mapped to 409 in `domain-error.middleware.ts`. `JoinGameSessionUseCase` throws it right after the room-code lookup (404 still first), before the update retrier, so nobody is added. A session's mode never changes, so the check outside the retry loop is safe. Classroom and `study-rct` joins are unchanged.
- **Contract.** `joinGameSession` gained a `description` and its 409 names `SOLO_SESSION_NOT_JOINABLE` beside `CONCURRENT_UPDATE_CONFLICT`; `ApiErrorCode` lists the code; `CreateSessionRequest.creatorDisplayName` documents the default "Player" (solo only). Request schemas regenerated (the description flows in, +3 lines). Bruno: join docs list `409 SOLO_SESSION_NOT_JOINABLE`; create-session docs name the "Player" default and the join refusal. `api-docs.html` regenerated. No route or operation count changed.
- **BDD.** New scenario "Nobody else can join a solo session by its room code" in `solo-session-journey.feature` (all steps already existed). The step "the session state should list participant … who has not left" had a stale key list (no `surveySubmitted`, added by react-survey 01), so it failed wherever it ran, including two places in `classroom-session-journey`; I added the key. Both features pass alone on `dev:local` (solo 9 scenarios, classroom 29).
- **Web.** `web/src/domain/join-session.ts` gains `SOLO_SESSION_NOT_JOINABLE_SENTENCE` and `joinRefusalSentence(error)` (that code → the sentence; anything else → the server's message, so `ROOM_CODE_NOT_FOUND` reads as before). `JoinSessionForm` passes it to `ErrorBanner` as `sentence`, keeping `error` so the dev code still shows.

**For later tickets.** Ticket 02's solo start never shows a room code, but the code is still in the create reply and state. `joinRefusalSentence` is the place for any further join-refusal sentences.

**Red → green cycles.**
1. `tests/functions/join-session.test.ts` "refuses a Solo Practice game's room code with 409 SOLO_SESSION_NOT_JOINABLE and adds nobody" → red `expected 200 to be 409`; green with the domain error, its 409 mapping and the mode check in the use case.
2. Classroom join still works: already pinned by "joins a session via room code and returns participant token" (and two others), so it could not go red first. Proved by temporarily refusing every mode: 3 join tests failed; restored.
3. `tests/bruno-collection-drift.test.ts` "the join docs name 409 SOLO_SESSION_NOT_JOINABLE, which ApiErrorCode lists, and creatorDisplayName's default is "Player"" → red `expected [ 'INVALID_REQUEST_BODY', …(30) ] to include 'SOLO_SESSION_NOT_JOINABLE'`; green with the OpenAPI and Bruno edits.
4. `web/tests/features/game-session/join-session.test.tsx` "says the code belongs to someone's Solo Practice game when the server refuses it…" → red (the banner showed the server's message); green with `joinRefusalSentence` in the form.

**Checks.** typecheck, typecheck:web, vitest (111 files, 1632 tests), lint (29, baseline), lint:web, lint:boundaries (6, baseline), build:web: all pass. Manual check (run `verify-solo01-join-refused`, dev:prototype, real Chrome, started signed out): a solo game made through the API (no account); typing its code and "Asha" in "Join a game" gave `POST /api/v1/sessions/join -> 409`, the status read the solo sentence plus `SOLO_SESSION_NOT_JOINABLE`, the path stayed `/login`, no seat stored.
