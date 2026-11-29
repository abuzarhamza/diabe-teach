# 02: A Board Neglect Heatmap per round, with card names

**What to build:** `getSessionAnalytics`'s `cohortSummary` gains a required `roundNeglectHeatmaps: RoundNeglectHeatmap[]`.
- **One entry per stored round board,** in round order. The list is `[]` before any board is dealt.
- **`RoundNeglectHeatmap` = `{ roundNumber, rows, cols, cells }`.**
  - `cells[row][col]` = `{ row, col, keywordId, displayLabel, neglectCount }`.
  - `neglectCount` is how many cohort learners never used that card in that round's chains, whatever each chain's verdict.
  - The cohort is the learners who haven't left, the same rule as the existing fields.
  - Labels come from the stored board's card copies.
- **The existing `boardNeglectHeatmap` stays unchanged.** Its description is sharpened to "board positions merged across rounds".
- **`getSessionAnalytics` contract notes** (docs only):
  - the numbers can still change at `completed`, through late rulings and leaves
  - `PACK_NOT_FOUND` can come back when the pinned pack is missing
  - a participant token for nobody in the session gets an empty report (recorded, not fixed)

Regenerate the generated request-schema module if the edits reach it.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Service test: one grid per stored board, each cell carrying the card id and label dealt there.
- [ ] Service test: a learner who used a card in Round 1 but not in Round 2 counts as neglecting it in Round 2.
- [ ] Service test: learners who left are excluded; with no board the list is `[]`; `boardNeglectHeatmap` is unchanged.
- [ ] BDD: one step asserting `roundNeglectHeatmaps` in the analytics reply. That feature alone passes on `dev:local`.
- [ ] Contract and generated-schema tests stay green.
