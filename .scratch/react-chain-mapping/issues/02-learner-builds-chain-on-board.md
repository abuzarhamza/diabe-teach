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

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: touching at corners, edges and the middle; the pickable cells for an empty path, a corner path, and a path whose neighbours are all used; push, pop, Undo and Clear; the minimum length; the same chain forward and reversed; labels from the board.
- [ ] Screen test: the board renders the labels; after a pick, only touching unpicked cards and the last pick are enabled, and the touching ones are highlighted.
- [ ] Screen test: pressing the last pick pops it; Undo and Clear work; the steps list and the "Pick at least N" hint follow the board's `minChainLength`.
- [ ] Screen test: a new round (changed phase or round) starts with an empty draft; a null board shows the message.
- [ ] `lint:web` passes (no `useEffect`, no `flushSync`).
- [ ] Manual check (verify-diabe-teach-web, `dev:local` + `dev:prototype`, no `VITE_API_KEY`): a learner builds a chain on a real dealt board.
