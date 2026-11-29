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

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: the class means, the blank-mean sentences, and the learners-counted line.
- [ ] Screen test: one table per round, with labels and "n of N" in each cell; the shading step follows the intensity; the key is present.
- [ ] Screen test: the empty state with no board; "Start a new game" is present; no learner report is rendered.
- [ ] Manual check: after the same game as in 03, the teacher sees the class means and both rounds' heatmaps with card names.
