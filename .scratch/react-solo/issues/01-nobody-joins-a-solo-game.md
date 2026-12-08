# 01: Nobody can join someone's Solo Practice game

**What to build:** A class learner who types the Room Code of a Solo Practice game is refused, and is told why.
- **API.** The join use case refuses a Game Session whose mode is `solo` with **409 `SOLO_SESSION_NOT_JOINABLE`** (a new domain error and `ApiErrorCode`), before any participant is added. Classroom joins are unchanged.
- **Contract.** `joinGameSession` documents the new 409; `ApiErrorCode` lists the code; `CreateSessionRequest.creatorDisplayName` documents its server default "Player". Regenerate request schemas if descriptions flow in; update the Bruno collection and api-docs; bump any hard-coded error/route counts the tests keep.
- **Web.** The class join form ("Join your class game" on `/login`) shows "That code belongs to someone's Solo Practice game. Check the code with your teacher." for that code, the same way it shows its other refusals.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Use-case/handler test: joining a solo game by its Room Code → 409 `SOLO_SESSION_NOT_JOINABLE`, roster unchanged.
- [ ] Test: joining a classroom game still works.
- [ ] BDD: a step in `solo-session-journey` asserts the refusal; that feature alone passes on `dev:local`.
- [ ] Screen test: the join form shows the solo sentence for that code.
- [ ] Contract, generated-schema and Bruno-drift tests green; all checks no worse.
