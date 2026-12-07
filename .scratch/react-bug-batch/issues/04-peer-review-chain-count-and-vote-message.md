# 04: Peer review says "1 chain" and the vote message clears

**What to build:** Two fixes in a learner's peer review, web only.
- **Count.** The classmates' chain count reads "1 chain" for one, "N chains" otherwise (a small pluralising helper in the web domain, or an existing one).
- **Vote recorded.** The confirmation belongs to the chain voted on: it shows "Vote recorded: <decision>." while that chain is unruled, disappears once the polled list shows the chain ruled (its locked ruling is what the learner sees), and a vote on another chain replaces it.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Pure test for the count wording (0, 1, 2).
- [ ] Screen test: one classmate chain → "1 chain"; two → "2 chains".
- [ ] Screen test: vote → "Vote recorded"; the next poll returns that chain ruled → the message is gone and the ruling shows.
- [ ] Screen test: voting on a second chain shows that vote's decision.
- [ ] typecheck:web, vitest, lint:web, build:web no worse.
