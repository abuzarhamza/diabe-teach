# Teacher's class Results at `completed`, across three tabs

At `completed` the instructor seat sees the class Results (react-results 04) in place of "coming soon": the class's Pretest and Posttest means, who is counted, the mean Chain Diversity Index as topics, and the Board Neglect Heatmap, one `<table>` per round. "Start a new game" stays where the control bar was. No learner report is shown. It polls `GET …/analytics` every 5 s.

## Sub-features

- `class-tests`: panel "The class before and after": "Covers N learners. Learners who left the game aren't counted."; regions "Pretest" (`dl.figures`: Mean correct) and "Posttest" (Mean correct, Mean wrong guesses, Mean "I don't know" answers), whole percents. A blank mean shows "No learner took the Pretest." / "No learner took the Posttest." instead.
- `class-topics`: panel "Chain Diversity Index": "Class average N of 7 topics" (diabe-teach has 7 domains).
- `heatmaps`: panel "Board Neglect Heatmap": `ul.heat-key` (aria-label "Key", five steps from "Every learner used it" to "More than three quarters never used it"), then one `table.heatmap` per round with caption "Round N", column headers "Column c", row headers "Row r", cells `td.tile[data-shade=0..4]` holding the card's label and "n of N". No buttons. With no board: "No board was dealt in this game."
- `start-new`: link "Start a new game" → `/setup`; no "Keywords you never used".

## Driving it with Claude in Chrome

Preconditions: baseline; teacher made with `vapi` sign-up and signed in through the UI (SKILL.md); on `/setup` both chain timers set to "No timer – I'll move them on", `Start game`; Asha and Bilal joined in tabs 2 and 3.

- **Pretest**: in each learner tab, one `javascript_tool` call defines `window.__res.call(method, path, body)` (reads its own seat token from `sessionStorage` `cc-session-seats-v1` inside the page, never returned) and posts `…/assessments/pretest` with every question id from `GET /api/v1/packs/diabe-teach/versions/1.0.0` → `pack.assessmentInstrument.questions` (note the `pack` wrapper). Expect 201, `recordedCount` 10.
- **Advance in the UI**: the teacher's next-phase button (`section[aria-label="Game controls"] button.primary`, one ref kept). After each click poll until its label changes.
- **Round 1**: each learner picks four touching row-0 tiles and submits with a story; the teacher's roster reads `Asha 1`, `Bilal 1`; advance to peer review; type feedback on Asha's chain and click "Approve Asha's chain".
- **Posttest**: advance through Round 1 results, Round 2 build, Round 2 review, Round 2 results to the Posttest; each learner tab posts `…/assessments/posttest` (201). Advance to the feedback survey, then "Finish the game →".
- **Read**: poll for `table.heatmap`, then return the panel texts, the key items, and per table its caption, rows × cols, first-row cells with `data-shade`, and button count (0). Expect 2 learners counted, "Class average 2 of 7 topics" (one learner crossed 3 or 4 of 7), Round 1 row 1 at "1 of 2" (shade 2) except the tile both learners used ("0 of 2", shade 0), Round 2 all "2 of 2" (shade 4).
- **Poll**: `read_console_messages` pattern `\[API\] GET /api/v1/(packs|sessions/[^/]+/analytics)`: one `/versions/1.0.0` read, analytics about every 5 s.
- End with `Sign out` on `/setup`.

## Gotchas

- The tool blocks version-shaped values ("1.0.0"): space them when recording.
- The two learners' chains share one tile only if their picks overlap (Asha columns 1–4, Bilal 4–7 here).
