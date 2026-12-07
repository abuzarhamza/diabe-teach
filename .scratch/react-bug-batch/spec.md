# Bug batch: seven small gaps in the web app and the pack read

**Status:** ready-for-agent

## Problem Statement

Every screen of a Classroom Game now works in the browser, but the verify-skill maintain passes left a trail of small product gaps that teachers and learners hit in ordinary play:

- A teacher who opens an **archived** pack's Pack Detail is still offered "Start Game with Pack", although the Pack Library hides it, and Game Setup then refuses the archived pack.
- A signed-in teacher who uses "Edit → save as new version" on a pack that has an Assessment Instrument (Pretest/Posttest quiz) sends a new Pack Version **without the answer keys**: the pack read hides `correctIndex` and `explanation` from an Account Token, so the editor copies the redacted questions and the new version is refused or loses its answers (teacher-login 09).
- The teacher's Lobby says "Waiting for classmates to join…" while one learner is already in, and shows the learner's hint "Keep this tab open. The game screen opens by itself when your teacher starts."
- During Chain Mapping the note "Pick a keyword touching your last one (highlighted)." stays on screen after the round has closed and the board can no longer be pressed.
- Peer review heads the classmates' list "1 chains".
- After a learner votes, "Vote recorded: Approve." stays on screen even after the teacher has ruled and locked that chain.
- In Results, a round in which no learner made a chain gets a fully shaded Board Neglect Heatmap, which reads as "the class ignored every keyword" instead of "nobody played this round".

## Solution

- **Archived packs:** the pack read (`GET /api/v1/packs/{packId}`) says whether the pack is archived (`isArchived`, as the list already does). Pack Detail of an archived pack hides "Start Game with Pack", says the pack is archived, and still offers "Edit → save as new version" (a new version un-archives the pack, per the teacher-login rule) and the way back to the Pack Library.
- **Quiz answer keys for teachers:** a valid Account Token unlocks the answer keys on both pack reads (latest and exact Pack Version), exactly as an instructor Capability Token does. Learners (participant Capability Tokens) and anonymous callers never see them. The Pack Editor then sends the full Assessment Instrument back, and "save as new version" works for a pack with a quiz.
- **Teacher's Lobby:** "Waiting for classmates to join…" shows to the teacher only while no learner is in (to a learner, while they are alone); the "Keep this tab open…" hint shows to learners only.
- **Keyword hint:** shows only while the round is open and a chain is being built.
- **"1 chain":** the count in peer review is singular for one.
- **Vote recorded:** the confirmation belongs to the chain voted on and disappears once that chain is ruled (its locked ruling replaces it).
- **Empty-round heatmap:** a round in which no cohort learner used any keyword shows "No learner made a chain in Round N." in place of its shaded table; other rounds keep their tables and the key.

## User Stories

1. As a teacher, I want Pack Detail to tell me a pack is archived, so that I don't wonder why it's missing from Game Setup.
2. As a teacher, I want "Start Game with Pack" hidden on an archived pack's detail, so that I am not sent to a Setup that will refuse it.
3. As a teacher, I want "Edit → save as new version" still offered on an archived pack I may edit, so that I can release a revised version that brings it back.
4. As a teacher, I want "Back to the Pack Library" on every Pack Detail, archived or not, so that I'm never stuck.
5. As a teacher, I want Pack Detail of an unarchived pack to look exactly as it does today, so that nothing I rely on moves.
6. As a teacher, I want a System Pack's detail to behave as today, so that the archive fix doesn't change System Packs.
7. As a teacher signed in with my account, I want to see each quiz question's correct answer and explanation when I read a pack, so that I can review and revise the quiz.
8. As a teacher, I want "Edit → save as new version" to keep the quiz's answer keys, so that the new version's Pretest and Posttest still score learners.
9. As a teacher, I want saving a new version of a pack with a quiz to succeed, so that I can update packs that have assessments.
10. As a teacher, I want the exact Pack Version read to show answer keys to my account too, so that both reads agree on what I can see.
11. As a learner, I must never receive the answer keys from any pack read, so that the Pretest and Posttest stay fair.
12. As an anonymous visitor, I must never receive the answer keys, so that the quiz can't be copied from the public library.
13. As a teacher with an expired or invalid Account Token, I want the pack read to refuse me as it does today (401), so that a bad token never silently drops to the anonymous view.
14. As an API client author, I want OpenAPI to say which callers see answer keys and that the pack read carries `isArchived`, so that the contract matches the server.
15. As a teacher in the Lobby, I want "Waiting for classmates to join…" only while nobody has joined, so that the screen doesn't contradict the roster.
16. As a teacher in the Lobby, I want no learner instructions ("Keep this tab open… when your teacher starts"), so that the screen speaks to me.
17. As a learner alone in the Lobby, I want to keep seeing "Waiting for classmates to join…", so that I know others are still coming.
18. As a learner in the Lobby, I want to keep seeing "Keep this tab open…", so that I don't close the game.
19. As a learner building a chain, I want the "Pick a keyword touching your last one" hint while I'm building, so that I know the next rule.
20. As a learner whose round has closed, I want the hint gone, so that I'm not told to pick keywords on a board I can no longer press.
21. As a learner in peer review with one classmate chain, I want to read "1 chain", so that the screen reads as proper English.
22. As a learner with several or no classmate chains, I want "N chains" / "0 chains" as today, so that counts stay consistent.
23. As a learner who just voted, I want "Vote recorded: Approve." (or Challenge), so that I know my vote counted.
24. As a learner whose voted chain has since been ruled by the teacher, I want the stale "Vote recorded" message gone, so that the ruling, not my old vote, is what I see.
25. As a learner who votes on a second chain, I want the confirmation to describe that latest vote, so that it is never about the wrong chain.
26. As a teacher reading Results, I want a round in which nobody made a chain to say so in words, so that I don't misread a blank round as a class that ignored every keyword.
27. As a teacher reading Results, I want rounds in which learners did make chains to keep their heatmap tables and the shading key, so that the analysis I rely on is unchanged.
28. As a teacher reading Results for a game with no board at all, I want "No board was dealt in this game." as today.
29. As a screen-reader user, I want the archived notice and the empty-round sentence as plain text in the page flow, so that they are announced.
30. As a developer, I want each fix covered by a rendered-screen or handler test that failed before it, so that the gaps don't come back.

## Implementation Decisions

- **Pack read carries `isArchived`.** The pack-by-id read adds `isArchived` (boolean, required), computed exactly as the list computes it today. The exact-Pack-Version read gains it too, so both reads share one response shape. The Pack Detail screen reads it from the existing pack hook; no new request.
- **Archived Pack Detail.** When `isArchived` is true: no "Start Game with Pack" link; a status line "This pack is archived, so it can't start a game. Unarchive it in the Pack Library, or save a new version." (wording may be polished); "Edit → save as new version" still shown unless it's a System Pack (unchanged rule); "Back to the Pack Library" always shown.
- **Answer keys for Account Tokens.** The pack-read use case's caller role gains a teacher case: a verified Account Token counts as entitled to answer keys, like an instructor Capability Token. Participant Capability Tokens and anonymous callers stay redacted. An Account Token that fails verification is a 401 as for any bad bearer token today. The route's auth (shared `createApiHandler`, ADR-0007) already accepts either token; only the use case's decision changes, inside the application layer. The list read is unchanged (it carries no answer keys).
- **Pack Editor sends the full quiz.** The new-version body already copies the base pack's `assessmentInstrument`; with the keys now present in the teacher's read, it is complete. No editor logic change is expected beyond what the tests demand.
- **Contract.** `docs/api/openapi.yaml` documents: `isArchived` on the pack and pack-version reads; the answer-key visibility rule (instructor Capability Token or Account Token see `correctIndex`/`explanation`; participants and anonymous never). Regenerate request schemas if descriptions flow into them; update the Bruno collection and api-docs to match.
- **Lobby.** The waiting note shows when there is no *other* learner: for the teacher, while the roster is empty; for a learner, while they are the only one. The "Keep this tab open…" note renders for the participant seat only.
- **Keyword hint.** Rendered only while the round accepts chains (the same `open` flag that enables board presses) and the path is non-empty; the polite live region itself stays so the announcement still works.
- **Chain count.** Singular "1 chain", plural otherwise, via a small pluralising helper in the domain layer (reuse an existing one if present).
- **Vote recorded.** The confirmation state holds the chain id with the decision; it renders only while that chain is unruled (the domain's existing ruled check), and a vote on another chain replaces it.
- **Empty-round heatmap.** A pure domain function decides a round is empty when every cell's `neglectCount` equals the cohort `participantCount` (no cohort learner used any card that round). Such a round renders "No learner made a chain in Round N." instead of its table. If every round is empty, the key and intro note are hidden as well. Web-only: no API change.
- **One branch, one PR into main**, tickets built in order test-first (ADR-0008 rules: no `useEffect`, no `flushSync`, TanStack Query only in `*-hooks.ts`).

## Testing Decisions

- A good test drives external behaviour: a rendered screen in jsdom over `web/tests/support/fake-fetch.ts` (which fails any unmatched request) and asserts what a user sees by role and name; or an HTTP handler test that asserts the response body. No assertions on component internals or hook calls.
- **API (handler tests, prior art: the existing pack-by-id and pack-version handler tests and the redaction tests from teacher-login):** Account Token sees `correctIndex`/`explanation`; participant Capability Token and anonymous don't; an invalid Account Token is 401; both reads carry `isArchived`, true after archive and false after unarchive; registering a new version built from the teacher's read of a pack with a quiz succeeds (201).
- **Pure domain tests:** the empty-round rule; the chain-count wording.
- **Rendered-screen tests (prior art: `PackDetailPage`, `LobbyView`, `ChainMappingView`, `PeerReviewView`, `TeacherResultsView` screen tests; `sessionScreenReplies(phase, role)`):**
  - Pack Detail archived vs not; System Pack unchanged.
  - Pack Editor: save as new version on a pack with a quiz sends the answer keys in the request body.
  - Lobby: teacher with 0 and 1 learners; learner alone and with a classmate; the hint per role.
  - Chain Mapping: hint while building in an open round, gone after close.
  - Peer review: "1 chain", "2 chains"; "Vote recorded" disappears once the polled list shows that chain ruled.
  - Teacher Results: an empty round shows the sentence, a played round keeps its table.
- Checks run one at a time: typecheck, typecheck:web, vitest (`--no-file-parallelism`), lint (29 baseline), lint:web, lint:boundaries (6 baseline), build:web; BDD one feature at a time on `dev:local` for the pack features.
- Afterwards a `maintain-verification-skill` pass on `verify-diabe-teach-web` (archived detail, Lobby, peer review and Results features) and a verify run in the real Chrome.

## Out of Scope

- Hiding the empty Pretest/Posttest sections in Results (a separate tidy-up awaiting the user's OK).
- Distinct accessible names for packs with the same title ("Archive <title>").
- Solo Practice (react-web-ui 13) and the Netlify deploy (react-web-ui 14).
- Changing the archive rules themselves (who may archive, or that a new version un-archives).
- Any change to the session API for the empty-round heatmap.

## Further Notes

- Sources: `.scratch/session-phase-deadlines/wiki/environment-backlog.md` (maintain passes `3ddc197`, `11ec339`, `d935d64`, `786d450`, `bb1d2b7`) and `.scratch/teacher-login/issues/09-new-version-of-pack-with-quiz.md`, which this spec supersedes.
- Seams confirmed with the user on 2026-12-07: existing screen and handler seams only, no new BDD scenario; `isArchived` goes in the API.
