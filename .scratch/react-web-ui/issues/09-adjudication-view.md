# 09: Peer Adjudication and Instructor Final Ruling

**Status:** done (2026-11-28, delivered as react-adjudication 01–04, last commit `b194568`)
**Blocked by:** 08
**Detailed spec:** `.scratch/react-adjudication/spec.md` (2026-11-28; supersedes the "What to build" and acceptance criteria below: the negative vote is `peer-challenge`, not `peer-challenge`; a small server fix (no self-votes, one vote per learner, `ai-evaluate` instructor-only); votes advisory; no quality score; ruling only in peer review).

**What to build:** `sessionsApi.listRoundChains` (polled 2 s through a named hook in `session-hooks.ts`, round from `state.activeRoundNumber`), `adjudicateChain`; `views/AdjudicationView.tsx` — learners cast `peer-approve`/`peer-challenge` on others' chains; instructor issues `instructor-approve`/`instructor-reject` with `qualityScore` 1..10 + feedback, which locks the chain.

## Acceptance criteria
- [ ] Tested as the rendered Session Shell over the fake fetch (`web/tests/features/game-session/adjudication-view.test.tsx`).
- [ ] Learners cannot vote on their own chain (UI hides it; server error still surfaced).
- [ ] Locked chains show the ruling and disable further votes.
