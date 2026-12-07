# 05: Results says when a round had no chains

**What to build:** In the teacher's Results, a round in which no cohort learner made a chain no longer shows a fully shaded Board Neglect Heatmap, web only.
- A pure domain rule: a round is empty when every cell's `neglectCount` equals the cohort `participantCount`.
- An empty round renders "No learner made a chain in Round N." in place of its table. Played rounds keep their tables. If every round is empty, the intro note and the shading key are hidden as well. "No board was dealt in this game." is unchanged.

**Blocked by:** None (can start immediately)

**Status:** done

**Spec:** `../spec.md`

- [x] Pure test: empty vs played round (including a round where one learner used one card, and `participantCount` 0).
- [x] Screen test: one empty and one played round → the sentence for the empty one, a table for the played one, key shown.
- [x] Screen test: all rounds empty → sentences only, no key.
- [x] typecheck:web, vitest, lint:web, build:web no worse.

## Comments

**Built (2026-12-07).**
- **Domain** `isEmptyRound(heatmap, participantCount)` in `web/src/domain/results-report.ts`: true when every cell's `neglectCount === participantCount`. With `participantCount` 0 every cell is 0, so the round counts as empty (nobody made a chain). It takes only `{ cells: { neglectCount }[][] }`.
- **View** `TeacherResultsView` `Heatmaps`: an empty round renders `<p className="empty">No learner made a chain in Round N.</p>` in place of its `HeatmapTable`, in round order. The intro note and the `Key` list render only while some round is played. "No board was dealt in this game." is unchanged. No API change.
- Verify recipe `features/results-teacher-class.md` updated (its gotcha said an empty round still had a table).

**Red → green cycles.**
1. `an empty round (react-bug-batch 05)` (4 pure cases: all N of N; one learner used one card; every card used; `participantCount` 0) → red `isEmptyRound is not a function` → added `isEmptyRound`.
2. `says so in place of the empty round's table, and keeps the played round's table and the key` → red "Unable to find … No learner made a chain in Round 1." → the view renders the sentence for an empty round.
3. `shows only the sentences, with no intro note or key, when no learner made a chain in any round` → red "expected <ul class="heat-key"> to be null" → note and key gated on any played round.

**Checks.** typecheck, typecheck:web, vitest `--no-file-parallelism` (111 files, 1629 tests), lint (29 baseline), lint:web, lint:boundaries (6 baseline), build:web: all pass / baseline. No BDD (web only).

**Manual check** (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`, run `bb05-empty-round`). Teacher signed in through the UI, started a no-timer game; Asha joined in tab 2 and built GTT → Thiazolidinediones → Hypertension → Diet in Round 1; the teacher advanced to Round 2 build and ended the game. Results: "Covers 1 learner.", the note, the 5-item key, a 7 × 7 "Round 1" table (row 1: four "0 of 1" at shade 0, Dyslipidaemia "1 of 1" at shade 4), then "No learner made a chain in Round 2." with no Round 2 table. The all-empty case was checked only in the screen test.
