# 05: Results says when a round had no chains

**What to build:** In the teacher's Results, a round in which no cohort learner made a chain no longer shows a fully shaded Board Neglect Heatmap, web only.
- A pure domain rule: a round is empty when every cell's `neglectCount` equals the cohort `participantCount`.
- An empty round renders "No learner made a chain in Round N." in place of its table. Played rounds keep their tables. If every round is empty, the intro note and the shading key are hidden as well. "No board was dealt in this game." is unchanged.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Pure test: empty vs played round (including a round where one learner used one card, and `participantCount` 0).
- [ ] Screen test: one empty and one played round → the sentence for the empty one, a table for the played one, key shown.
- [ ] Screen test: all rounds empty → sentences only, no key.
- [ ] typecheck:web, vitest, lint:web, build:web no worse.
