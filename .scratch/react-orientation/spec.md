# Spec: Trial Orientation in the React web app

**Status:** ready-for-agent
**Supersedes:** the "What to build" and acceptance criteria of `.scratch/react-web-ui/issues/07-orientation-view.md` (that ticket now points here).
**Depends on:** react-web-ui 05 (done; it is the phase controls) and react-results 01 (done; it is the pinned Pack Version read, `usePinnedPack`). Everything through Round Summary is merged into `main` as of `3bf321a`.
**Research:** `.scratch/research/orientation-api-contract.md`, as of `3bf321a`.
**Decided by the user on 2026-12-03:**
- Calibration Examples **plus a practice board that lives only in the browser**.
- Packs without examples get **rules built from the pack**, and a practice board dealt in the browser.
- The teacher sees **the same screen**, to project.
- **"How to play" also appears in the Lobby.**
- Test seam: rendered screens over the fake fetch, plus pure domain tests, as in every earlier React feature.

## Problem Statement

When the teacher presses "Start the trial round →", everyone sees "Trial round" and "This part of the game is coming soon".

In the source paper, the trial round is where learners learn the game: a 15-minute hands-on round on a real board, with the instructor coaching. Learners practise forming chains and explaining the links before anything counts. Without it:
- learners meet the rules for the first time in Round 1, against the clock
- they've never seen what a valid chain looks like, or why a chain is refused

The built-in pack already carries what's needed: the paper's Figure 2 board and three **Calibration Examples**. Two chains are valid (9 and 7 keywords). The third is invalid, with a reason ("Pancreas" and "Islet Cells" don't touch). Nothing in the web app shows them.

The Lobby, where learners wait before the trial round, doesn't explain the rules either.

The contract and the code also disagree on one field. A Calibration Example's `invalidReason` is optional in the OpenAPI contract, required in the server's domain type, and missing from the web's type.

## Solution

### Trial Orientation (`trial-orientation`)

Both roles see the same screen, so the teacher can project it. It has three parts:

1. **How to play.** The rules come from the pack:
   - its board size (`rows × cols`)
   - "keywords that touch: sideways, up or down, or diagonally"
   - "no keyword twice"
   - its minimum chain length
   - "explain each link, then tell the story of the whole chain"
   - "submit as many chains as you like before time runs out"
   - "in peer review, approve or challenge classmates' chains; your teacher has the final say"
   - "your longest approved chain ranks you, then how many were approved"

   Nothing is hard-coded to "7×7" or "diabetes".
2. **Worked examples.** These appear only when the pack has Calibration Examples and a calibration board.
   - Each example is a card with its title, "Valid" or "Not valid", the chain as "A → B → C", and its story.
   - Choosing an example traces it on the pack's fixed calibration board, shown read-only.
   - An invalid example also shows its `invalidReason`, and the board marks the step that breaks the rule (the first pair that doesn't touch).
   - A pack without examples shows "This pack has no worked examples. Try the practice board below."
3. **Practice board.**
   - **The board:** the calibration board when the pack has one. Otherwise, a board dealt in the browser from the pack's cards, at the pack's board size. The deal is fixed for this game, so a reload shows the same board.
   - **Picking:** it works exactly like Round 1: cards touching the last pick are highlighted, the rest are disabled, and the last pick can be taken back. Undo and Clear are available.
   - **"Check my chain":** it says whether the chain would pass the game's rules: long enough, every step touching, no repeats. If not, it says why.
   - **Nothing is sent to the server.** The teacher doesn't see learners' practice. It's for learning the moves. The teacher can use it on the projector to demonstrate.

The teacher's control bar is unchanged: "Teacher-paced" and "Start Round 1 →". A learner who joins late lands here.

### Lobby (`pretest`)

The Lobby gains the same **How to play** panel, headed "Read while you wait", so learners can read the rules before the trial round starts. Nothing else in the Lobby changes.

### Contract

The OpenAPI contract makes `CalibrationExample.invalidReason` **required and nullable**, as the server always sends it. The web type gains it.

## User Stories

### Learner

1. As a learner waiting in the Lobby, I want to read how to play, so that I'm ready when the game starts.
2. As a learner, I want the rules to state this pack's board size and minimum chain length, so that they match the board I'll play on.
3. As a learner, I want the trial round to show worked examples of chains, so that I see what a good chain looks like.
4. As a learner, I want each example marked "Valid" or "Not valid", so that I learn to judge chains.
5. As a learner, I want to see each example traced on its board, so that I understand what "touching" means.
6. As a learner, I want an invalid example to show why it is invalid, and which step breaks the rule, so that I don't make the same mistake.
7. As a learner, I want the story of each example, so that I learn how to explain a chain.
8. As a learner, I want to practise building a chain on a board before Round 1, so that I learn the moves without pressure.
9. As a learner, I want the practice board to behave exactly like the real one (highlighted touching cards, take-back, Undo, Clear), so that Round 1 holds no surprises.
10. As a learner, I want to check whether my practice chain would pass the rules, and be told why not, so that I can learn from mistakes.
11. As a learner, I want practice to count for nothing and stay private, so that I can experiment freely.
12. As a learner, I want my practice board to stay the same if I reload, so that I don't lose my place.
13. As a learner in a pack with no worked examples, I want to be told so and pointed to the practice board, so that the screen still helps.
14. As a learner who joins late, I want to land on the trial round with everything above, so that I can catch up.
15. As a keyboard or screen-reader user, I want the examples, the boards and the check result to be labelled and reachable, so that I can learn the game without a mouse.

### Teacher

16. As the teacher, I want the same screen as the class, so that I can project it and talk the class through it.
17. As the teacher, I want to trace each example on the big screen, so that I can explain valid and invalid chains.
18. As the teacher, I want to demonstrate a chain on the practice board, so that I can show the moves live.
19. As the teacher, I want the control bar unchanged ("Start Round 1 →"), so that I move on when the class is ready.
20. As the teacher, I want the Lobby to show the rules too, so that early arrivals have something useful to read.

### For the people building the app and the API

21. As a developer, I want the calibration board turned into the same board shape the game uses, by a pure function, so that the existing board view and chain rules work on it.
22. As a developer, I want the practice deal (when the pack has no calibration board) as a pure, seeded function, so that it is tested and stable.
23. As a developer, I want the "would this chain pass?" check and the broken-step finder as pure functions built on the existing chain rules, so that the trial round and Round 1 never disagree.
24. As a developer, I want the rules text built from `boardConfig` by a pure function, so that it is tested for any board size.
25. As a developer, I want `invalidReason` documented as the server sends it (required, nullable) and present in the web type, so that the contract, the server and the web agree.
26. As a developer, I want a pack fixture with a calibration board and both a valid and an invalid example, so that orientation tests use realistic data.

## Implementation Decisions

### API: contract only
- `CalibrationExample` in `docs/api/openapi.yaml` adds `invalidReason` to `required`, keeping its type `string | null`. This matches the domain type and what the server always sends.
- Regenerate the request-schema module if the edit reaches it.
- No route or server behaviour changes.

### Recorded, not fixed (Further Notes)
- **The validator's warning is misleading.** Its warning on empty examples promises an AI use that doesn't exist.
- **Example contents are never checked.** The pack validator doesn't check an example's path, `keywordIds`, adjacency or length.
- **The built-in Chain C wording.** Its reason says "horizontally or diagonally", which leaves out vertical steps. That is the paper's wording.

### Web: types and data
- `CalibrationExample` in the packs API module gains `invalidReason: string | null`.
- The screen reads the pack through the existing `usePinnedPack(state.packId, state.packVersion)`: the exact Pack Version the game uses, with no token. If the pack read fails, the rules still render from what is known, the examples and practice are replaced by the error banner, and the read retries.

### Web: domain (one pure orientation module, built on `chain-path`)
- **Calibration board.** It turns `adjudicationRubric.calibrationBoardCardIds` and `pack.cards` into the board shape `ChainBoard` uses:
  - `rows` and `cols` come from the grid.
  - `minChainLength` comes from `boardConfig`.
  - `seed` is a fixed marker for "calibration".
  - Each cell carries its card.

  It returns nothing when the pack has no calibration board, or when the grid names a card the pack doesn't have.
- **Practice deal.** It deals the pack's cards into a `rows × cols` board with a seeded shuffle, seeded by the session id, so the board is stable per game and per reload. It never needs the server.
- **Practice check.** Given the board and a path, it says whether the chain would pass: long enough, every step touching, no repeats. Otherwise it names the first failed rule in learner words. It reuses `chain-path`'s `touches` and `isLongEnough`.
- **Broken step.** For an example path, it finds the index of the first pair that doesn't touch, or `null`.
- **Rules text.** The ordered rule lines, filled from `boardConfig` (board size, minimum chain length), using glossary words.

### Web: views
- **Routing.** `SessionShellPage` routes view `"orientation"` to an orientation view for both roles, keyed by `roundViewKey` as usual. The teacher keeps the control bar; the learner keeps Leave.
- **How to play.** A shared panel component, used both in the orientation view and in `LobbyView`. The Lobby uses the tag "Read while you wait"; the trial round uses "Trial round".
- **Examples.**
  - Each is a card showing its title, "Valid"/"Not valid", the labels "A → B", the story and, for invalid ones, `invalidReason`.
  - "Show on board" traces it on the read-only calibration board with `ChainBoard`.
  - The broken step is marked on the board and named in text, for example "Step 2 → 3 doesn't touch", so colour is never the only cue.
- **Practice board.**
  - It is `ChainBoard` with the same press, highlight, take-back, Undo and Clear behaviour as the chain-mapping builder, reusing `chain-path` and not a copy.
  - "Check my chain" shows the result in a polite live region.
  - It has no story box and no Submit, and it never calls the API.
- **Stale comment.** The comment in `session-phase` about ticket 06 deciding how the Pre-test and the Lobby share `pretest` is replaced: ticket 06 was dropped, and `pretest` is the Lobby.
- **Lint rules.** No `useEffect` and no `flushSync`. Words follow the glossary and avoid its _Avoid_ terms ("sample chain", "demo path", "fixture").

## Testing Decisions

- **What a good test checks:** only what a learner or teacher can see (text, which cards are traced, enabled and highlighted, the check result) and the requests the fake fetch records. Tests never check hook internals. This is the seam the user confirmed on 2026-12-03.
  - Every request needs a reply, so tests stub the pinned pack read (`GET /api/v1/packs/diabe-teach/versions/1.0.0`) and the state.
- **Fixtures.** The shared pack fixtures gain a pack with a small calibration board (3×3 is enough) and one valid and one invalid example, each with a hand-checked path. The expected values come from the paper's Figure 2 logic and from hand checks, not from the code.
- **Domain tests:**
  - **Calibration board:** shape and labels, and the missing-board and unknown-card cases.
  - **Practice deal:** the same seed gives the same board; different seeds give different boards; every cell has a card from the pack.
  - **Practice check:** too short, a non-touching step, a repeat (each with its sentence), and a passing chain.
  - **Broken step:** finds the index for an invalid path, and gives `null` for a valid one.
  - **Rules text:** the lines for a 7×7 board with minimum 4 and a 5×6 board with minimum 3.
- **Rendered screens over the fake fetch.**
  - **The trial round,** checked for both the learner and the instructor seat:
    - The rules show the pack's board size and minimum.
    - The examples are listed with Valid/Not valid and their stories.
    - "Show on board" traces an example.
    - The invalid example shows its reason, and the broken step is named.
    - The practice board highlights touching cards, takes back the last pick, and does Undo and Clear.
    - "Check my chain" gives each verdict.
    - **No request other than the state and the pack read is recorded.** This proves practice is never sent.
  - **A pack without examples:** the no-examples note and a practice board dealt in the browser.
  - **The Lobby:** How to play appears in `pretest` for both roles.
  - **Existing tests updated:** the tests that pinned "Trial round … coming soon" (join-session, instructor-advance) now expect the orientation view.
- **Contract:** the contract and generated-schema tests stay green after the `invalidReason` change.
- **Live check.** A new feature in `verify-diabe-teach-web`, added through `maintain-verification-skill`, run on `dev:prototype` with no `VITE_API_KEY`, in two tabs (teacher and learner):
  1. Both see How to play in the Lobby.
  2. The teacher starts the trial round, and both see the rules and the three Figure 2 examples.
  3. Tracing Chain C marks the broken step.
  4. The learner builds a practice chain, and "Check my chain" says it passes.
  5. No practice request reaches the server.
  6. "Start Round 1 →" deals the real board.

## Out of Scope

- **Server-backed practice:** sending practice chains, or letting the teacher see them. The user chose browser-only practice.
- **A presenter-only teacher view.** The user chose the same screen for both roles.
- **Per-link reasons in the examples.** The pack has none.
- **Fixing the content of the built-in Chain C** ("horizontally or diagonally"), and adding pack-validator checks of example contents. Both are recorded only.
- **Using Calibration Examples for AI adjudication.** `ai-evaluate` is a placeholder.
- **Solo Practice's orientation** (ticket 13).
- **A timed trial round.** Game Setup sends `null`, so it is teacher-paced, and this spec adds no timer choice.

## Further Notes

- **The mismatches from the research note:**
  - Fixed in the contract: (1) `invalidReason`.
  - Recorded only: (2) the misleading AI warning; (3) a pack can have examples without a calibration board, which the calibration-board adapter handles by returning nothing; (4) the Chain C wording.
  - Moot on the web: (5) the default 900 s timer, since the web always sends `null`.
- **The practice board is the calibration board when the pack has one.** The paper reshuffles after the trial round "so that familiarity … provides no unfair advantage". The server already deals Round 1 freshly from the seed, so practising on the Figure 2 layout gives no advantage.
- **Join has no phase check,** so a learner can join during the trial round. That is intended, and covered by user story 14.
