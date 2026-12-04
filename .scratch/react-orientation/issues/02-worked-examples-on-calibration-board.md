# 02: Worked examples on the calibration board

**What to build:** The trial round adds **Worked examples** from `adjudicationRubric.calibrationExamples`.
- **Each example is a card:** its title, "Valid" or "Not valid", the chain as "A → B → C" (labels from the pack's cards), and its story.
- **Tracing:** "Show on board" traces the example on the pack's fixed calibration board, shown read-only with `ChainBoard`. "Hide on board" clears it.
- **Invalid examples** also show their `invalidReason`. The first step whose cards don't touch is marked on the board and named in text, for example "Step 2 → 3 doesn't touch", so colour is never the only cue.
- **No examples:** a pack with no examples, or with no calibration board, shows "This pack has no worked examples. Try the practice board below."

The orientation domain module gains two pure functions:
- **The calibration-board adapter.** It turns `calibrationBoardCardIds` and `pack.cards` into the `BoardGridView` shape: `rows` and `cols` from the grid, `minChainLength` from `boardConfig`, and a fixed calibration `seed`. It returns nothing when the grid is missing or names an unknown card.
- **The broken-step finder.** It returns the index of the first pair that doesn't touch, or `null`.

**Blocked by:** 01 (How to play, in the Lobby and the trial round)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: the adapter's shape and labels; the missing grid and unknown card cases; the broken step for an invalid path and `null` for a valid one. The expected values are hand-checked, not recomputed.
- [ ] Screen test: examples listed with Valid/Not valid, labels and story; Show on board traces the path; the invalid example shows its reason and names the broken step.
- [ ] Screen test: the no-examples note for a pack without examples and for one without a calibration board.
- [ ] Manual check: the built-in pack's three Figure 2 examples; tracing Chain C marks the Pancreas → Islet Cells step.
