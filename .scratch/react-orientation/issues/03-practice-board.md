# 03: The practice board

**What to build:** The trial round adds a **Practice board** that lives only in the browser.
- **Which board:** the calibration board when the pack has one (02's adapter). Otherwise, a board dealt in the browser from the pack's cards at `boardConfig.rows × cols`, with a seeded shuffle seeded by the session id, so the board is the same after a reload.
- **Picking:** it works exactly like Round 1, reusing `chain-path` and not a copy:
  - any first pick
  - the cards touching the last pick highlighted and the others disabled
  - the last pick can be taken back
  - Undo and Clear
- **"Check my chain":** it says in a polite live region whether the chain would pass, or names the first rule it fails: too short (with the pack's minimum), a step that doesn't touch, or a repeated keyword.
- **What it doesn't have:** no story box, no Submit, and **no request to the server**. The teacher sees the same practice board and can use it on the projector to demonstrate.

The orientation domain module gains two pure functions:
- **The practice deal,** seeded.
- **The practice check,** built on `touches` and `isLongEnough`.

**Blocked by:** 02 (Worked examples on the calibration board)

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: the deal gives the same board for the same seed and a different one for another seed, and every cell is a pack card; the check covers too short, not touching and a repeat (each with its sentence) and a passing chain.
- [x] Screen test: highlighting, take-back, Undo, Clear and each "Check my chain" verdict, for the learner and instructor seats.
- [x] Screen test: after a whole practice session, **no request other than the state and the pack read was recorded**.
- [x] Screen test: a pack without a calibration board gets a dealt practice board of the pack's size.
- [x] Manual check (two tabs): both see the practice board; the learner's practice chain passes the check; no practice request reaches the server; "Start Round 1 →" then deals the real board.

## Comments

**Built (2026-12-03).**
- `web/src/domain/orientation.ts`:
  - `practiceDeal(pack, seed)`: a Fisher–Yates shuffle of `pack.cards` driven by `seedrandom(seed)` (the same npm module and shuffle as the server's `BoardDealer`). The first `rows × cols` cards fill the grid row by row. The result has the same shape as `calibrationBoard` (`seed` = the session id). It returns `null` when the pack has fewer cards than the board needs.
  - `practiceCheck(board, path)` → `{ passes, sentence }`. It checks in this order: too short (`isLongEnough`), then the first step that doesn't touch (`brokenStep`, so `touches`), then the first repeated keyword (`inPath`). The sentences are:
    - "Too short: a chain needs at least N keywords."
    - "Step 2 → 3 doesn't touch: A and B aren't next to each other."
    - "X is used twice: you can't use a keyword twice."
    - "This chain would pass: N keywords, every step touches, no repeats."
  - `NO_PRACTICE_BOARD_SENTENCE` ("This pack has too few keywords to deal a practice board.") covers a pack with no calibration board and too few cards. `packDetail()` (3 cards, 5×6) is such a pack.
- `seedrandom` (+ `@types/seedrandom`) was added to `web/package.json`, following AGENTS.md "popular npm modules first". The `web-domain-stays-pure` boundary rule allows it.
- `views/PracticeBoard.tsx`: a `section` labelled "Practice board", placed after Worked examples in `OrientationView`, only once the pack is read (on error the banner replaces it, as for the examples). It contains:
  - `ChainBoard` with `label="Practice board"` and `pressCell`, so it has the same highlighting and take-back as Round 1
  - "Check my chain", Undo and Clear (Undo and Clear are disabled on an empty chain, and focus moves to the board when they empty it)
  - the verdict in a `role="status"` `aria-live="polite"` paragraph. Any change to the chain clears the verdict.
  - No story box, no Submit, no API hook.
- The board is `calibrationBoard(pack) ?? practiceDeal(pack, state.sessionId)`, worked out on each render (it is cheap and pure, so it needs no state).

**Notes for later.**
- Through the UI, only the "too short" and "would pass" verdicts can be reached: chain-path never lets a learner make a step that doesn't touch, or a repeat. The domain test covers all four.
- The verify skill still has no orientation feature file (the spec's live check through maintain-verification-skill). This run's recipe is below.

**Red → green cycles (in order).**
1. `orientation.test.ts` "deals a 2 × 3 board of the pack's cards …", "same board for the same seed", "different board for another seed" → red (`practiceDeal` not a function); green: `practiceDeal` with seedrandom.
2. "gives nothing when the pack has fewer cards than a 3 × 3 board needs (8 of 9)" → red (got a board); green: the card-count guard.
3. "says a 2-keyword chain is too short …" → red (not a function); green: `practiceCheck` with `isLongEnough`.
4. "names the first step that doesn't touch: GLUT4 → Pancreas is step 2 → 3" → red (got passes: true); green: `brokenStep` and the labels.
5. "names a repeated keyword: Insulin → GLUT4 → Insulin" → red (passes: true); green: the repeat rule.
6. "passes Insulin → GLUT4 → Glucose → Glycogen" → red (empty sentence); green: the pass sentence.
7. `orientation-view.test.tsx` "for a participant/instructor seat, highlights the cards touching the last pick … takes the last pick back" → red (no "Practice board" region); green: `PracticeBoard` and its `ChainBoard`. I wrote the `?? practiceDeal` fallback here too early (see 10).
8. "… Undo takes back the last pick and Clear empties the chain" → red (no Undo); green: Undo and Clear.
9. "… Check my chain says a 2-keyword chain is too short, then that a 3-keyword chain would pass" (also checks that a change clears the verdict) → red (no status); green: the button and the live region.
10. "… a whole practice session sends nothing: only the state and the pack read are recorded" and "deals a pack without a calibration board at the pack's 2 × 3 size" passed at once, so I proved each by breaking the code:
    - Making "Check my chain" POST to `/sessions/ses_1/chains` failed the first test (the extra request was recorded).
    - Removing the `?? practiceDeal` fallback failed the second ("Unable to find group Practice board").
    I restored both.
11. "says so when the pack has too few cards for its 5 × 6 board (3 cards)" → red (the note was missing); green: `NO_PRACTICE_BOARD_SENTENCE`.

**Checks.**
- typecheck ✓
- typecheck:web ✓
- vitest (no file parallelism) 1521/1521 ✓
- lint: 29 (the known baseline)
- lint:web ✓
- lint:boundaries: 6 (the known baseline)
- build:web ✓
- No BDD run: the server did not change.

**Manual check** (verify-diabe-teach-web, dev:prototype, no `VITE_API_KEY`, run `.verification/orientation-03/`). The teacher account was made with `vapi` and signed in through the UI, then the teacher started the game in tab 1. Learner Asha joined in tab 2.
- After "Start the trial round →", both tabs showed the 49-card practice board (the Figure 2 calibration board, row 0 Retinopathy … Diet), all enabled.
- Asha picked Retinopathy → Pancreas. The cards touching Pancreas were highlighted (Ulcer, Autoimmune, Glycemic Index, Hypoglycemia), and Check said "Too short: a chain needs at least 4 keywords."
- She then added Ulcer → Sulfonylureas, and Check said "This chain would pass: 4 keywords, every step touches, no repeats."
- With the console cleared just before practice, the learner tab logged only `GET /api/v1/sessions/<id>` polls.
- "Start Round 1 →" dealt a fresh board (group "Board", row 0 Transplant, Glycemic Index, …) with the story box, and the practice board was gone. The teacher then signed out.
- I did not run the teacher's own practice picks in Chrome: the screen tests cover that seat.
