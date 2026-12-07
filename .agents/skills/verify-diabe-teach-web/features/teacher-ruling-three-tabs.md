# Teacher rules on chains in peer review, across three tabs

In `round-N:peer-adjudication` the teacher's game screen (instructor seat) keeps the read-only board and "Learners", and replaces "Chains this round" with "Chains to review": a `To check` / `All` filter (To check by default), the note "Learners vote during peer review. Your ruling is final and locks the chain.", and per chain the peer-vote tally, each voter's latest vote with its comment, and a ruling form. Approve and Reject stay disabled until the feedback is non-blank. A ruling locks the chain: the card shows "🔒 Your ruling: …" (focused), the status gains "· teacher ruling 🔒", and the control bar's "N chains still to check" counts down and disappears at 0, while the next-phase button stays enabled. The learners see the ruling on the next poll: their classmate cards lose the vote controls and show "Teacher ruled: …", and My chains shows "Teacher: <feedback>".

## Sub-features

- `tr-open`: after `Start Round 1 peer review →` the pill reads "ROUND 1: PEER REVIEW", the bar holds "Teacher-paced" (with Setup's "No timer"), "2 chains still to check" and `Show Round 1 results →` (enabled); `To check` is pressed; each card shows "Peer votes: 👍 0 · ✋ 0", and `Approve <name>'s chain` / `Reject <name>'s chain` are disabled with the hint "Write feedback to approve or reject this chain.".
- `tr-tally`: after both learners vote, each card shows the tally and a `list` "Peer votes on <name>'s chain" with "<voter>: 👍 Approve — comment" or "<voter>: ✋ Challenge — comment".
- `tr-approve`: feedback with surrounding spaces and `Approve Asha's chain` send `POST …/adjudicate -> 200`; "Chain approved and locked." (`role="status"`), the focused `p.ruling` "🔒 Your ruling: Approved — <trimmed feedback>", no form, status "APPROVED · TEACHER RULING 🔒", bar note "1 chain still to check".
- `tr-reject`: `Reject Bilal's chain` with feedback: "Chain rejected and locked.", "🔒 Your ruling: Not approved — …", the bar note empty, the next-phase button still enabled. The just-ruled card stays under To check; `All` then `To check` shows "Nothing waiting for review.".
- `tr-learners-see`: the voter's "Vote recorded: …" message empties (react-bug-batch 04); each learner's classmate card shows "<STATUS> · TEACHER RULING 🔒" and "Teacher ruled: Approved|Not approved — feedback" with no vote controls; My chains shows the locked status, the class votes, the comments and "Teacher: <feedback>".
- `tr-server`: the round's chains read by a `vapi` learner show `approved` / `rejected`, `verdict.isLocked: true`, `decidedBy: "instructor"`, the trimmed feedback, and no `qualityScore`.

## How to get to it (user POV)

- Teacher: start a game on `/setup`, let learners join and build, then `Start Round 1 peer review →` on the control bar.
- Learners: join by Room Code in their own tabs, submit chains in Round 1, vote in peer review (see [Learners review classmates' chains and vote](./peer-review-learner-votes.md)).

## Driving it with Claude in Chrome

Preconditions:

- Baseline from [README](./README.md), and `vweb doctor` is healthy. `vapi` and `vweb` are not on PATH: run them from the repo root as `node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts …` and `node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts …` (see [README](./README.md#commands)).
- The [three-tab setup](../SKILL.md#drive) in Round 1 peer review, and the votes from [peer-review-learner-votes](./peer-review-learner-votes.md): Asha challenged Bilal's chain, Bilal approved Asha's.

Steps:

- **`tr-open`.** Right after the advance (before any vote), poll tab 1 for `[aria-label="Filter chains"]` and read the pill, the bar (`section[aria-label="Game controls"]`: `[role=timer]`, `.note[aria-live]`, `button.primary` text and `disabled`), the filter buttons' `aria-pressed`, the panel notes, the cards' text and the enabled tiles (0). `find` the feedback textareas, `Approve Asha's chain`, `Reject Bilal's chain`, `All` and `To check`: the four ruling buttons are listed "(disabled)". Screenshot.
- **`tr-tally`.** After the votes, read each card's `p.tally` and its `ul[aria-label^="Peer votes on"] li` entries.
- **`tr-approve`.** `read_console_messages` (`\[API\] POST`, `clear: true`). Click Asha's "Feedback for the learner" textarea, type "  Good chain; give link 3 a reason.  ", click `Approve Asha's chain`. Poll for `aside p.toast.ok[role=status]` text, wait 300 ms, then read `document.activeElement` (class `ruling`), the bar note and each card's `.by`, `.status`, `p.ruling` and whether it still has a `textarea`. The console shows one `POST …/adjudicate -> 200`.
- **`tr-reject`.** Click Bilal's feedback textarea, type "Amylin to C-peptide does not follow.", click `Reject Bilal's chain`. Poll until the status reads "Chain rejected and locked.", then read the bar note (empty), the next-phase button (enabled) and the cards under To check (Bilal's, ruled). Click `All`, then `To check`: "Nothing waiting for review.", 0 cards.
- **`tr-learners-see`.** In tabs 2 and 3, poll for `aside article.chain p.ruling`, then read `aside p.toast.ok[role=status]` (empty: the chain voted on last is now ruled), the classmate card's text, the count of `article .vote` (0) and My chains' text and `ul[aria-label="Comments on your chain"] li`. Screenshot tab 2.
- **`tr-server`.** `vapi req teacher-ruling-three-tabs second-view-chains GET '/api/v1/sessions/{{sessionId}}/rounds/1/chains' --auth chenToken --expect 200` (the `vapi` learner from the voting feature) and read each chain's `status` and `verdict`.
- **Console.** `read_console_messages` with `onlyErrors: true` in all three tabs: none.
- **Finish.** `navigate` tab 1 to `/login` and click `Sign out`, close tab 3, tab 2, then tab 1, run cleanup.

## Gotchas

- Advance with the teacher's bar, not `vapi`: the instructor seat lives in tab 1, so `vapi` has no instructor token for this game.
- A ruling refused (locked, left, deleted) can't be provoked in the browser with one teacher tab; screen tests cover it (`web/tests/features/game-session/teacher-ruling.test.tsx`, `rulings-and-refusals.test.tsx`).
- Ruling a second chain moves the "kept" card: after `tr-reject` only Bilal's card is left under To check, Asha's has gone. That is the design (one kept card), not a lost chain: `All` shows both.
- The learners' panel count reads "1 chain" in a two-learner game (each sees one classmate chain); "N chains still to check" on the teacher's bar was already singular for 1.
- With Setup's 4-minute "Reviewing chains" the votes and rulings fit, but "No timer" for both rounds removes the clock from the run; the timer itself is covered by [instructor controls](./instructor-controls-two-browsers.md).
