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

**Status:** done

**Spec:** `../spec.md`

- [x] Service test: one grid per stored board, each cell carrying the card id and label dealt there.
- [x] Service test: a learner who used a card in Round 1 but not in Round 2 counts as neglecting it in Round 2.
- [x] Service test: learners who left are excluded; with no board the list is `[]`; `boardNeglectHeatmap` is unchanged.
- [x] BDD: one step asserting `roundNeglectHeatmaps` in the analytics reply. That feature alone passes on `dev:local`.
- [x] Contract and generated-schema tests stay green.

## Comments

**Built (2026-11-28).**
- `CohortAnalyticsService.#roundNeglectHeatmaps` maps `session.roundBoards` (already in round order) to `{ roundNumber, rows, cols, cells }`. A learner "used" a card when any of their chains of **that round** lists its `keywordId`, whatever the verdict. Cohort = learners with `leftAt === null`, the same list as every other field. Labels are `card.displayLabel` from the board's stored copy.
- DTO types `RoundNeglectHeatmap` and `RoundNeglectHeatmapCell` live in `session-analytics.dto.ts`. The OpenAPI schemas of the same names are referenced from `CohortAnalyticsReport.roundNeglectHeatmaps` (required).
- `boardNeglectHeatmap` is unchanged; its description now says "board positions merged across rounds".
- Contract notes on `getSessionAnalytics`: numbers can change at `completed`, the 404 lists `PACK_NOT_FOUND`, and the empty report for an unknown participant is recorded as a known gap.
- The generated request-schema module didn't change (response schemas aren't in it). I regenerated `api-docs.html` after updating the Bruno doc, which still listed the old cohort field names and now asserts `roundNeglectHeatmaps` is an array.
- BDD: `assessment-journey.feature` "Participant submits posttest…" gained "the analytics report should have a neglect heatmap for each round board". It checks rounds `[1, 2]`, a full grid of labelled cells and `neglectCount` 1 (Alice made no chain).

**For tickets 03/04.** The web can name heatmap cells straight from `roundNeglectHeatmaps`, with no pack read. Intensity is `neglectCount / participantCount`, and `participantCount` can be 0. The diabe-teach pack deals all 49 cards each round, so the same card appears in both grids at different positions.

**Not done.** No web manual check, because no screen reads the field yet.
