# Learner's Results report at `completed`, across two tabs

At `completed` a learner seat sees its own Results (react-results 03) in place of "coming soon": Pretest and Posttest side by side with class averages and the change in signed points, the Chain Diversity Index as "N of M topics", and "Keywords you never used" grouped by Semantic Domain with names from the pinned Pack Version. It never shows a heatmap or a classmate's data, and it polls `GET …/analytics` every 5 s. The teacher's class Results are in [results-teacher-class.md](./results-teacher-class.md).

## Sub-features

- `results-tests`: the "Pretest and Posttest" panel: regions "Pretest" and "Posttest" (`dl.figures`: Correct, Wrong guesses "n of N (p%)", "I don't know" answers, Uncertainty Calibration "0.00") with "Class average p%" beside them, the calibration sentence, and region "The change" (Knowledge gain / Guessing reduction as "+20 points" / "−10 points"). Missing tests: "You didn't take the Pretest, so there are no test results to show.", "Only the Pretest was taken, so there's no change to show yet.", "This pack has no Pretest or Posttest, so there are no test results to show."
- `results-topics`: "Chain Diversity Index": "Your approved chains crossed N of 7 topics." (diabe-teach has 7 domains) and "Class average N of 7 topics"; with no approved chain the sentence adds "Only approved chains count: a chain still to check or not approved crosses none."
- `results-keywords`: "Keywords you never used": one region per Semantic Domain (h3 = domain label, `ul.roster` of display labels), unknown ids last under "Other keywords"; "You used every keyword on the board in a chain. Well done!" when none.
- `results-privacy`: no `table`, no other learner's name in `.results`.
- `results-poll`: `[API] GET …/analytics -> 200` about every 5 s; the pack read is `GET /api/v1/packs/diabe-teach/versions/<packVersion>`.

## How to get to it (user POV)

A learner joins with the Room Code and stays on `/sessions/<id>` until the teacher finishes the game.

## Driving it with Claude in Chrome

Preconditions: baseline; a game created with `vapi` with every timer `null` (see SKILL.md "A game advanced through the API"); two learner tabs joined in the browser as Asha and Bilal.

- **Pretest through the API (no Pretest screen yet, ticket 06)**: in each learner tab, one `javascript_tool` call that reads its own seat from `sessionStorage` `cc-session-seats-v1` inside the page (never returned), reads the question ids from `GET /api/v1/packs/diabe-teach/versions/1.0.0`, and sends `POST /api/v1/sessions/<id>/assessments/pretest` `{ answers: { <qid>: 0..3 | "I_DONT_KNOW" } }` with `authorization: Bearer <seat token>`. Return only status, stage and `recordedCount` (201, 10). Keep the helper on `window` for the Posttest.
- **Round 1**: `vapi` advance twice to `round-1:chain-mapping`; in each tab build a chain of four touching row-0 tiles in the UI and `Submit chain` (see [chain mapping](./chain-mapping-learner.md)). `vapi` advance to `round-1:peer-adjudication`, read the chains with the instructor token, and `instructor-approve` one learner's chain with feedback.
- **Posttest**: `vapi` advance through `round-1:round-summary`, `round-2:chain-mapping`, `round-2:peer-adjudication`, `round-2:round-summary` to `posttest`; each tab posts `…/assessments/posttest` the same way (201, with `report`). Advance to `feedback-survey` and `completed`.
- **Read the report**: in each tab poll until an `h2` "Keywords you never used" exists, then return the `.results > section.panel` texts, `section[aria-label="The change"]` figures, `document.querySelectorAll('table').length` (0) and whether the other learner's name appears (false). Expect the approved learner "crossed 3 of 7 topics" (four cards across three domains) and the other "0 of 7" with the approved-only sentence.
- **Poll**: `read_console_messages` pattern `\[API\] GET /api/v1/(packs|sessions/[^/]+/analytics)`: one `/versions/1.0.0` read, analytics about every 5 s.

## Gotchas

- The tool blocks version-shaped values ("1.0.0"): space them when recording.
- A Posttest needs that learner's own Pretest (409 otherwise), and every question must be answered (422).
- Results numbers can still change at `completed` (late rulings, leaves); the page follows on its next poll.
