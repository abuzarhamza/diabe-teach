# 02: Learner builds a chain on the board

**What to build:** In `round-1:chain-mapping` and `round-2:chain-mapping`, a learner seat sees the board in place of "coming soon" and can build a Concept Chain. Submitting comes in 03.

**The board:**
- It is a `rows × cols` grid of buttons showing each card's `displayLabel`.
- Each button's accessible name is the keyword and, once picked, its step number. Each has `aria-pressed`.

**Picking:**
- The first pick may be any card.
- After that, only the cards touching the last pick are enabled (Chebyshev-8, diagonals count), and they get the highlight.
- Cards already in the chain are disabled.
- The last pick stays enabled, and pressing it takes it back.
- A hint says "Pick a keyword touching your last one (highlighted)."

**The path:** each picked card shows its step number, and an SVG line traces the path.

**The builder:** it lists the numbered steps, has Undo and Clear, and shows "Pick at least N touching keywords." using the board's `minChainLength`.

The view is keyed per phase and round, so the draft resets when the round changes. A round with `activeBoard: null` shows a plain message.

The chain rules are a pure domain module:
- touching
- the pickable cells
- press (push or pop)
- Undo and Clear
- long enough
- same chain, forward or reversed
- labels for a path

Board and chain fixtures go in the shared test support, with an `activeBoard` override on the session-state builder.

**Blocked by:** 01 (The dealt board carries its minimum chain length)

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: touching at corners, edges and the middle; the pickable cells for an empty path, a corner path, and a path whose neighbours are all used; push, pop, Undo and Clear; the minimum length; the same chain forward and reversed; labels from the board.
- [x] Screen test: the board renders the labels; after a pick, only touching unpicked cards and the last pick are enabled, and the touching ones are highlighted.
- [x] Screen test: pressing the last pick pops it; Undo and Clear work; the steps list and the "Pick at least N" hint follow the board's `minChainLength`.
- [x] Screen test: a new round (changed phase or round) starts with an empty draft; a null board shows the message.
- [x] `lint:web` passes (no `useEffect`, no `flushSync`).
- [x] Manual check (verify-diabe-teach-web, `dev:local` + `dev:prototype`, no `VITE_API_KEY`): a learner builds a chain on a real dealt board.

## Comments

**Built (2026-11-27).** `web/src/domain/chain-path.ts` holds the chain rules (`touches`, `isNextStep`, `isPickable`, `pickableCells`, `pressCell`, `undoPath`, `clearPath`, `isLongEnough`, `isSameChain`, `pathLabels`, plus `stepIndex`/`inPath`/`isLastPick`); tested in `web/tests/domain/chain-path.test.ts`. `views/ChainBoard.tsx` is the board (reusable: without `onPress` it is read-only, every tile disabled, for the teacher in 05). `views/ChainMappingView.tsx` is the learner layout: `ChainBuilder` keeps the draft path in `useState`; the shell's `roundViewKey` key resets it per phase/round. `SessionShellPage` routes `chain-mapping` to it for participant seats only; the instructor still gets `ComingSoonView` until 05.

**Choices later tickets need.** The SVG polyline uses a viewBox of one unit per cell (`col + 0.5, row + 0.5`) with `vector-effect: non-scaling-stroke`, so no DOM measuring and no effect. Board tiles sit in a focusable `group` "Board" (`tabIndex -1`); when Undo/Clear empties the chain, focus moves there in the click handler. The "Pick at least N touching keywords." hint is a polite live `.note` at the bottom of the "Build a chain" panel; 03 should extend it with "Add the story to submit." and add the rationale inputs between the `list` "Your chain" items (each `li` text is "N. Label"). `isSameChain` is ready for 03's local duplicate check.

**Fixtures.** `web/tests/support/session-fixtures.ts`: `boardView(minChainLength = 3, labels = BOARD_LABELS, seed)` (a 3 × 3 board: Insulin, GLUT4, Glucose / Liver, Glycogen, Glucagon / Pancreas, Beta cell, HbA1c), `submittedChain(chainId, learner, path, overrides, board)` (a `SubmittedChainListItem`), and an `activeBoard` override on `sessionState`/`stateReply`. The old "coming soon" test in `join-session.test.tsx` now uses `trial-orientation`.

**Manual check.** Run `cm02-board` (dev:prototype via launch.sh, no `VITE_API_KEY`): a learner joined in Chrome, the teacher advanced over the API to Round 1; on the real 7 × 7 board (min 4) the learner picked 4 touching cards, popped the last, used Undo and Clear (focus to the board), no console errors. Evidence in `.verification/cm02-board/chain-board/`. The skill's route table now describes the board; a feature recipe for it is left to the live-check work in this spec (maintain-verification-skill).
