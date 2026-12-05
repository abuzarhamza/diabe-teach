# Teacher follows the round live, across two tabs

In `round-N:chain-mapping` the teacher's game screen (instructor seat) shows the same dealt board read-only (every tile disabled, no builder), the note "Round N · select a chain to trace it", a "Learners" panel with each learner's chain count this round, and a "Chains this round" panel. Both panels poll `GET …/rounds/N/chains` every 2 s, so a learner's new chain shows up within about 2 s: "<name> · N keywords", its status, "A → B → C", the story, and `Trace on board`. Tracing marks the chain's tiles with their steps, draws the line, changes the note to "Showing <name>'s chain" and turns the button into `Hide on board`.

## Sub-features

- `tm-readonly-board`: after `Start Round 1 →`, 49 tiles with 0 enabled, no `Submit chain`/`Undo`/`Clear` and no textboxes, the note "Round 1 · select a chain to trace it", the bar with the timer (05:00), `+1 min`, `Start Round 1 peer review →` and `End game`; `ul[aria-label=Learners]` lists "Asha" with count `0`; "No chains submitted yet this round.".
- `tm-live-update`: a learner's submit appears in the teacher's tab within about 2 s: the count becomes `1` and one `article.chain` shows "Asha · 4 keywords", "To check", the labels and the story.
- `tm-trace`: `Trace on board` marks the 4 tiles `aria-pressed` ", step N", draws `.overlay polyline`, adds class `sel` to the card, sets the note "Showing Asha's chain", and becomes `Hide on board` (focus stays on it). `Hide on board` undoes all of that.

## How to get to it (user POV)

- Teacher: start a game on `/setup` and use the control bar: `Start the trial round →`, then `Start Round 1 →`.
- Learner: join on another device (here, another tab) and build chains (see [Learner builds and submits chains](./chain-mapping-learner.md)).

## Driving it with Claude in Chrome

Preconditions:

- Baseline from [README](./README.md), and `vweb doctor` is healthy. `vapi` and `vweb` are not on PATH: run them from the repo root as `node --import tsx .agents/skills/verify-diabe-teach-api/scripts/vapi.ts …` and `node --import tsx .agents/skills/verify-diabe-teach-web/scripts/vweb.ts …` (see [README](./README.md#commands)).
- A teacher account made with `vapi` and signed in through the UI (see [SKILL.md: teacher account](../SKILL.md#drive)). Tab 1 is the teacher, tab 2 the learner, both made by you.

Steps:

- **Setup.** In tab 1, sign in, wait for `/setup` (the only playable pack, `diabe-teach`, is preselected), click `Start game` and poll for `.room .code`. In tab 2 (`tabs_create_mcp`), join as `Asha` with that code. Tab 2's `/login` shows the signed-in panel above `Join a game`: that's fine. Wait for "A Asha" in tab 1's Lobby roster.
- **`tm-readonly-board`.** In tab 1 click `Start the trial round →` (the view is the trial round: How to play, Worked examples and a Practice board, see [Trial Orientation](./trial-orientation-two-tabs.md); its tile buttons are gone once Round 1 starts), `find` again, click `Start Round 1 →`, poll for `[aria-label=Board]` and read the fields above. Read a roster entry as `li.firstChild.textContent + ' ' + li.querySelector('b').innerText`: `li.innerText` runs the name and count together ("Asha0").
- **`tm-live-update`.** In tab 1 install a watcher: a 25 ms `setInterval` that stores `Date.now()` on `window` once `ul[aria-label=Learners] li b` reads `1` and `aside article.chain` exists. In tab 2, `find` four touching tiles (the first four of row 0), the story box and `Submit chain`, pick the four and type a story. Install a capture-phase `click` listener in tab 2 that stores `Date.now()` when the target is `Submit chain`, then click it. Read tab 2 (toast, My chains), then poll tab 1 until the watcher fired and read the roster and the card. Record both stamps and the difference (run `maintain-web-2026-11-27-cm`: 0.77 s).
- **`tm-trace`.** `find` `Trace on board` in tab 1, click it, read the note, the pressed tiles, the line, the button text, the `sel` class and the focus. Screenshot. Click it again (`Hide on board`) and read that all of it is undone.
- **Second view.** The chain is proved from both tabs (My chains in tab 2, the list in tab 1). Tab 1's console shows `GET …/rounds/1/chains -> 200` every ~2 s; check `onlyErrors` in both tabs.
- **Finish.** `navigate` tab 1 to `/login` and click `Sign out` (the game screen has no TopBar), close tab 2, then tab 1, run cleanup.

## Gotchas

- Advance with the teacher's control bar, not `vapi`: the instructor seat was made in the browser, so `vapi` has no instructor token for this game. Don't copy it out of storage.
- The next-phase button keeps its ref across an advance while its name changes: wait for the new label before clicking the same ref again (see [SKILL.md: the teacher's next-phase button](../SKILL.md#drive)).
- The roster in "Learners" and the Lobby roster are different lists: the Lobby's `ul[aria-labelledby="roster-heading"]` is gone in Round 1.
- Ruling a chain (Approve/Reject) and the "To check"/"All" filter exist only in peer review, not in chain mapping: after `Start Round 1 peer review →` this panel becomes "Chains to review" (see [Teacher rules on chains](./teacher-ruling-three-tabs.md)).
