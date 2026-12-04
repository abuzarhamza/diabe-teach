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

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: the adapter's shape and labels; the missing grid and unknown card cases; the broken step for an invalid path and `null` for a valid one. The expected values are hand-checked, not recomputed.
- [x] Screen test: examples listed with Valid/Not valid, labels and story; Show on board traces the path; the invalid example shows its reason and names the broken step.
- [x] Screen test: the no-examples note for a pack without examples and for one without a calibration board.
- [x] Manual check: the built-in pack's three Figure 2 examples; tracing Chain C marks the Pancreas → Islet Cells step.

## Comments

**Built (2026-12-03).**
- `web/src/domain/orientation.ts`:
  - `calibrationBoard(pack)` gives a `BoardGridView`-shaped board, or `null`. `rows` is the grid's row count and `cols` its widest row. `minChainLength` comes from `boardConfig`, and `seed` is `CALIBRATION_SEED` ("calibration"). It returns `null` for a missing or empty grid, or for an unknown card id. Its input is structural (`CalibrationPack<C>`), so the domain imports nothing from `api/`, and it is generic over the card type, so the result is a real `BoardGridView` for `ChainBoard`.
  - `brokenStep(path)` gives the index `i` of the first pair `path[i] → path[i+1]` that doesn't touch (chain-path's `touches`), or `null`. Pair `i` is named "Step i+1 → i+2".
  - Also `NO_EXAMPLES_SENTENCE`.
- `views/WorkedExamples.tsx` is a `section` labelled "Worked examples", rendered by `OrientationView` only once the pack is read. On error, the banner replaces it.
  - Layout `.main`: the left column holds the polite trace note (`role="status"`: "Pick an example to see it on the board" / `Showing "<title>"` / `…: step 2 → 3 doesn't touch`) and the read-only `ChainBoard`. The right column holds one `article.chain` per example: an `h3` title, a Valid/Not valid tag, "A → B" (labels from `pack.cards` by `keywordIds`), the story, and for invalid examples the `invalidReason` plus "Step 2 → 3 doesn't touch". Then the "Show on board"/"Hide on board" toggle (the traced card gets `sel`).
  - With no examples, or no usable calibration board, the section shows only the note.
- `ChainBoard` gains two optional props, both no-ops for existing callers:
  - `label`: the group name, "Board" by default. Here it is "Calibration board", so ticket 03's practice board can keep its own name.
  - `brokenStep`: both cards of that pair get `.tile.broken` (dashed `--bad` outline), and a dashed `--bad` SVG line joins them.
- `calibrationPackDetail()` is now typed `CurriculumPackDetail` (cast), so tests can read `adjudicationRubric.calibrationBoardCardIds`.

**For ticket 03.**
- `calibrationBoard(pack)` is the practice board when it is non-null. Give the practice `ChainBoard` its own `label`: two groups named "Board" would clash.
- The no-examples note already says "Try the practice board below", so the practice panel should come after Worked examples.
- The verify skill has no orientation feature file yet: the spec's live check (maintain-verification-skill) is still to do.

**Red → green cycles (in order).**
1. `orientation.test.ts` "turns the 3 × 3 grid into a board …": red (`calibrationBoard` not a function), then green with the adapter.
2. and 3. "gives nothing for a pack without a calibration board" and "… names a card the pack doesn't have". I had written both guards with cycle 1, so these could not go red first. I proved them by removing the guards temporarily: both failed, then I restored them.
4. "finds the first pair that doesn't touch …" + "gives null when every step touches …": red (`brokenStep` not a function), then green with `brokenStep`. I added two tests with the green code: the built-in Chain C path gives 1, and "first of several breaks" gives 0.
5. `orientation-view.test.tsx` "lists the pack's examples for a participant/instructor seat …": red (no "Worked examples" region), then green with `WorkedExamples`.
6. "traces an example on the read-only calibration board …": red (no group "Calibration board"), then green with `ChainBoard`'s `label` and the trace toggle.
7. "shows why the invalid example is invalid, names its broken step …": red (the `invalidReason` was not found), then green with the reason, the step text, the status note and `ChainBoard`'s `brokenStep`.
8. "says so for a pack with no Calibration Examples" / "… no calibration board …": red (the note was missing), then green with the note branch.

**Checks.**
- typecheck ✓
- typecheck:web ✓ (it first failed on the fixture's inferred type; fixed as above)
- vitest (no file parallelism) 1502/1502 ✓
- lint: 29 (the known baseline)
- lint:web ✓
- lint:boundaries: 6 (the known baseline)
- build:web ✓
- No BDD run: the server did not change.

**Manual check** (verify-diabe-teach-web, dev:prototype, no `VITE_API_KEY`, run `.verification/orientation-02/`). The game was created and advanced with `vapi`, and learner Asha joined in Chrome.
- The trial round listed the three Figure 2 examples: A and B "Valid", C "Not valid" with its reason and "Step 2 → 3 doesn't touch".
- The 7×7 calibration board showed 49 disabled tiles.
- "Show on board" on Chain C traced Autoimmune 1 → Islet Cells 2 → Pancreas 3 → Retinopathy 4. Islet Cells and Pancreas were outlined dashed, with a dashed line between them, and the note read "…: step 2 → 3 doesn't touch".
- The console showed only the join POST and no errors.
- The teacher's seat was checked in screen tests only.
- Note: `.status` renders the step text uppercase on screen. Its text content is unchanged.
