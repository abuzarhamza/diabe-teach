# 04: Peer review says "1 chain" and the vote message clears

**What to build:** Two fixes in a learner's peer review, web only.
- **Count.** The classmates' chain count reads "1 chain" for one, "N chains" otherwise (a small pluralising helper in the web domain, or an existing one).
- **Vote recorded.** The confirmation belongs to the chain voted on: it shows "Vote recorded: <decision>." while that chain is unruled, disappears once the polled list shows the chain ruled (its locked ruling is what the learner sees), and a vote on another chain replaces it.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] Pure test for the count wording (0, 1, 2).
- [x] Screen test: one classmate chain → "1 chain"; two → "2 chains".
- [x] Screen test: vote → "Vote recorded"; the next poll returns that chain ruled → the message is gone and the ruling shows.
- [x] Screen test: voting on a second chain shows that vote's decision.
- [x] typecheck:web, vitest, lint:web, build:web no worse.

## Comments

**Built (web only).** `chainCountLabel(count)` in `web/src/domain/adjudication.ts` ("1 chain", else "N chains") heads Review classmates. The other private `plural` helpers (pack-editor, game-setup, pack-library) were left alone. In `PeerReviewView`, the confirmation state is now `{ chainId, decision }`. It renders "Vote recorded: <decision>." only while that chain is in the polled list and not `isRuled`. Each vote replaces the state, so a vote on another chain takes over. A refused vote still clears it, as before. The wording is unchanged (lowercase decision, as the existing tests pin it).

**Red → green cycles, in order:**
1. `chainCountLabel > is singular for one chain and plural otherwise` (red: not a function) → added the helper.
2. `heads one classmate chain "1 chain"` (red: no "1 chain" text) → the view uses the helper.
3. `drops "Vote recorded" once the polled list shows that chain ruled, and shows the ruling` (red: `expected 'Vote recorded: approve.' to be null`) → confirmation keyed by chain id and hidden once that chain is ruled.
4. Pins of behaviour the code already had, proved by breaking the code: `heads two classmate chains "2 chains"` failed when the helper was made always singular. `a vote on a second chain replaces the confirmation, which stays when the first chain is ruled` failed when the first vote was kept (`setRecorded(r => r ?? …)`). Both were restored afterwards.

**Test fixtures.** `peer-review.test.tsx` adds a third learner, Chen (`chn_3`), and `VOTE_ON_3`. The poll-driven tests wait with `findByText(..., { timeout: 4000 })` for the real 2 s poll.

**Manual check** (verify-diabe-teach-web, dev:prototype, run `bb04-peer-review`; Asha in Chrome, teacher/Bilal/Chen through `vapi`). Round 1: "1 CHAIN", then "Vote recorded: approve.". After the API ruling the status was empty and "Teacher ruled: Approved — Clear story." showed. Round 2: "2 CHAINS". Approving Bilal and then challenging Chen showed "Vote recorded: challenge.". It stayed after Bilal's chain was ruled. The verify feature file's two stale gotchas were updated.

