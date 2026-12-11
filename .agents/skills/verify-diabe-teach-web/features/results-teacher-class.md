# Teacher's class Results at `completed`, across three tabs

At `completed` the instructor seat sees the class Results (react-results 04) in place of "coming soon": the class's Pretest and Posttest means, who is counted, the mean Chain Diversity Index as topics, and the Board Neglect Heatmap, one `<table>` per round. "Start a new game" stays where the control bar was. No learner report is shown. It polls `GET …/analytics` every 5 s.

## Sub-features

- `class-tests`: panel "The class before and after": "Covers N learners. Learners who left the game aren't counted."; regions "Pretest" (`dl.figures`: Mean correct) and "Posttest" (Mean correct, Mean wrong guesses, Mean "I don't know" answers), whole percents. A blank mean shows "No learner took the Pretest." / "No learner took the Posttest." instead.
- `class-topics`: panel "Chain Diversity Index": "Class average N of 7 topics" (diabe-teach has 7 domains).
- `heatmaps`: panel "Board Neglect Heatmap": `ul.heat-key` (aria-label "Key", five steps from "Every learner used it" to "More than three quarters never used it"), then one `table.heatmap` per round with caption "Round N", column headers "Column c", row headers "Row r", cells `td.tile[data-shade=0..4]` holding the card's label and "n of N". No buttons. A round no counted learner made a chain in (every cell "N of N") shows "No learner made a chain in Round N." (`p.empty`) in place of its table; if every round is empty, the intro note and the key are hidden too (react-bug-batch 05). With no board: "No board was dealt in this game."
- `start-new`: link "Start a new game" → `/setup`; no "Keywords you never used".

## How to get to it (user POV)

The teacher starts a game on `/setup`, runs it from `/sessions/<id>` with the next-phase button or `End game`, and stays on that tab: at `completed` the Results replace the round screens there.

## Driving it with Claude in Chrome

Preconditions: baseline; teacher made with `vapi` sign-up and signed in through the UI (SKILL.md); on `/setup` both chain timers set to "No timer – I'll move them on", `Start game`; Asha and Bilal joined in tabs 2 and 3.

- **Pretest**: in each learner tab define `__seat` / `__test` (SKILL.md "Pretest and Posttest as a browser learner seat"; the pinned read wraps the pack in `pack`) and run `await __test('pretest', pick)`. Expect `{ status: 201, recorded: 10 }`.
- **Advance in the UI**: the teacher's next-phase button (`section[aria-label="Game controls"] button.primary`, one ref kept). After each click poll until its label changes.
- **Round 1**: each learner picks four touching row-0 tiles and submits with a story; the teacher's roster reads `Asha 1`, `Bilal 1`; advance to peer review; type feedback on Asha's chain and click "Approve Asha's chain".
- **Posttest**: advance through Round 1 results, Round 2 build and Round 2 review to Round 2 results. Since react-survey 02 the teacher's Next there ("Start the feedback survey →") advances twice, straight past Post-test, so reach Post-test with one advance from the teacher tab's own seat instead: define `__seat` in the teacher tab (same helper) and run `await __seat('POST', '/api/v1/sessions/{id}/phase', { action: 'advance' })` (state `posttest`; the tab shows the waiting card "Round play is over. Your teacher will start the feedback survey next." and Next "Start the feedback survey →"). Then each learner tab runs `await __test('posttest', i => i % 4)` (`{ status: 201, withReport: true }`). Advance to the feedback survey, then "Finish the game →".
- **Read**: poll for `table.heatmap`, then return the panel texts, the key items, and per table its caption, rows × cols, first-row cells with `data-shade`, and button count (0). Expect "Covers 2 learners.", "Class average N of 7 topics" where N is half the approved learner's topics, rounded (the Semantic Domains of their four cards: 3 → "2 of 7" in run `res04-teacher-results`, 2 → "1 of 7" in run `maintain-web-2026-11-28-res`), one 7 × 7 table "Round 1" (row 1 at "1 of 2", shade 2, except the tile both learners used: "0 of 2", shade 0), then "No learner made a chain in Round 2." (`p.empty`) in place of a Round 2 table (no chain was made in Round 2; before react-bug-batch 05 it was a table of "2 of 2" at shade 4), and the intro note and the 5-item key still shown.
- **`empty-round` (short path).** No assessments needed: on a no-timer game with Asha (tab 2) and Bilal (joined with `vapi`), each makes one Round 1 chain (Bilal's through `vapi` on another row), the teacher advances to Round 1 peer review, Round 1 results and "Start Round 2 · new board →", then `End game` and `Yes, end the game`. Read: "Covers 2 learners.", the intro note, 5 key items, one table "Round 1" (Asha's four row-1 tiles "1 of 2" at shade 2, the rest of row 1 "2 of 2" at shade 4) and "No learner made a chain in Round 2." (run `maintain-web-2026-12-07-bb`). The all-empty case (no note, no key, only the sentences) is the `end-game` step in [instructor controls](./instructor-controls-two-browsers.md).
- **Poll**: `read_console_messages` pattern `\[API\] GET /api/v1/(packs|sessions/[^/]+/analytics)`: at least one `/versions/1.0.0` read (none if this tab already read that version in an earlier game), and another each time the tab is brought to the front (TanStack Query refetches on window focus; seen in run `full-web-2026-12-07-bb`, harmless since a Pack Version never changes), analytics about every 5 s.
- End with `Sign out` on `/setup`.

## Gotchas

- The tool blocks version-shaped values ("1.0.0"): space them when recording.
- A round in which nobody submitted a chain has no table since react-bug-batch 05: it reads "No learner made a chain in Round N." (run `bb05-empty-round`: Asha built one Round 1 chain, the teacher advanced to Round 2 build and clicked `End game`; Round 1 table plus the Round 2 sentence and the key).
- The two learners' chains share one tile only if their picks overlap (Asha columns 1–4, Bilal 4–7 here).
