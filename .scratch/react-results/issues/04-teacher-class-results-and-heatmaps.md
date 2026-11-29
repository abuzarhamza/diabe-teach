# 04: The teacher's class Results and heatmaps

**What to build:** At `completed`, an instructor seat sees the class Results in place of "coming soon":
- **The class's two tests.** The Pretest and Posttest mean correct %, plus the Posttest mean wrong guesses and "I don't know" answers. Blank means are explained ("No learner took the Posttest").
- **Topics.** The mean Chain Diversity Index, as topics crossed.
- **Who is counted.** "Covers N learners", noting that learners who left aren't counted.
- **Board Neglect Heatmap, one per round,** from `roundNeglectHeatmaps` (ticket 02):
  - a `<table>` with row and column headers
  - each cell shows the keyword's label and "n of N"
  - each cell is shaded by the results module's intensity, in a few steps, with a key
  - "No board was dealt in this game." when the list is empty
- **"Start a new game"** stays where the control bar was. There is no learner report.

The view reuses `ChainBoard`'s grid look, but cells are not buttons.

**Blocked by:** 02 (A Board Neglect Heatmap per round, with card names), 03 (The learner's Results report)

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: the class means, the blank-mean sentences, and the learners-counted line.
- [x] Screen test: one table per round, with labels and "n of N" in each cell; the shading step follows the intensity; the key is present.
- [x] Screen test: the empty state with no board; "Start a new game" is present; no learner report is rendered.
- [x] Manual check: after the same game as in 03, the teacher sees the class means and both rounds' heatmaps with card names.

## Comments

**Built (2026-11-28).**
- **View** `views/TeacherResultsView.tsx`, routed from `SessionShellPage` for `results` + instructor (`ComingSoonView` is now only the default case). It reuses `useSessionAnalytics` and `usePinnedPack` (for the topic count) and waits for both ("Working out the class results…"). A failed analytics read shows a banner and the poll retries; a failed pack read falls back to "N% of the pack's topics".
- **Class before and after**: regions "Pretest" (Mean correct) and "Posttest" (Mean correct, Mean wrong guesses, Mean "I don't know" answers) in `dl.figures`. A stage with any blank mean shows only "No learner took the Pretest." / "…Posttest.". "Covers N learners. Learners who left the game aren't counted." sits above them.
- **Heatmap**: one `table.heatmap` per `roundNeglectHeatmaps` entry, caption "Round N", `th scope=col` "Column c" (plus an empty corner `th`), `th scope=row` "Row r", and `td.tile[data-shade]` cells with the label and "n of N". Shade from `heatmapShade(heatmapIntensity(…))`; CSS shades mix `--pick` into `--surface` (22/45/72/100 %), so it works in both themes. `ul.heat-key` (aria-label "Key") lists `HEATMAP_KEY`. Empty list: "No board was dealt in this game." and no key.
- **Domain** (`results-report.ts`): `HEATMAP_KEY`, `neglectCountPhrase`, `learnersCountedSentence`, `missingClassMeanSentence`, with tests.
- **Fixtures**: `instructorResultsReplies(cohort?)` in `session-fixtures.ts`. Instructor tests that reach `completed` (`instructor-advance`, `instructor-extend-end`, `learner-leave`) now serve it. The end-game test asserts the "The class before and after" heading instead of the old "Results" placeholder heading.
- Verify recipe `features/results-teacher-class.md` added, and the feature map updated.

**Manual check** (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`, run `res04-teacher-results`). The teacher signed in, set up and advanced the whole game in the UI, and approved Asha's Round 1 chain in the UI. Asha and Bilal joined in two tabs and built Round 1 chains in the UI. Their Pretest and Posttest went through the API from their own tabs. At `completed` the teacher saw:
- 2 learners counted
- Pretest 25%; Posttest 10% / 50% / 40%
- "Class average 2 of 7 topics"
- two 7 × 7 tables (Round 1, Round 2) with card names
- Round 1 row 1 at "1 of 2" (shade 2), and the shared tile Hypoglycemia at "0 of 2" (shade 0); Round 2 all "2 of 2" (shade 4)
- the key, "Start a new game", no buttons in the tables, no learner report

The pack read was `/versions/1.0.0`, and analytics polled every ~5 s.

**Not met / notes.** The tables scroll sideways inside their panel on narrow screens, because a 7 × 7 board of labels doesn't fit 360 px. A pack with no assessment shows "No learner took the …" for the teacher (the ticket doesn't ask for anything more).
