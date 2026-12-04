# Spec: Chain Mapping in the React web app (build and submit a Concept Chain on the dealt board)

**Status:** ready-for-agent
**Supersedes:** the "What to build" and acceptance criteria of `.scratch/react-web-ui/issues/08-chain-mapping-view.md` (that ticket now points here).
**Depends on:** react-web-ui 05, delivered as react-game-setup 01–06 (done as of `ff95b37`). That work gave us the instructor seat, Next phase, the phase timer and its grace-window helper, and the shared session fixtures.
**Research:** `.scratch/research/chain-mapping-api-contract.md` (as of `db31412`). It holds the contract details, line references and the contract and code mismatches this spec relies on.

**Decided by the user on 2026-11-27:**
- The minimum chain length is added to the dealt board in the API.
- The teacher sees the board, a live chain list and per-learner counts. Rulings stay in ticket 09.
- Cards that can't be picked next are disabled, and the cards touching the last pick are highlighted.
- The test seam is the same as Game Setup's: rendered screens over the fake fetch, plus one domain test for the chain rules.

## Problem Statement

When the teacher presses "Start Round 1 →", the server deals a board of Keyword Cards and opens the round for Concept Chains. In the React web app, everyone in the game then sees a "coming soon" panel under the timer.
- A learner cannot see the board, cannot build a chain of touching keywords, and cannot explain the links or submit anything. The round, which is the point of the game, cannot be played.
- The teacher cannot see the board the class is working on, who has submitted, or which chains are coming in.

There is a second, smaller problem. The minimum chain length the server enforces comes from the Pack Version the game is pinned to, and the session state does not carry it. The only way for a browser to learn it today is to read the pack. That returns the latest version, so if a teacher publishes a new version during a game, the browser can show a different minimum from the one the server enforces.

## Solution

**The board in the state.** The dealt board now carries the round's minimum chain length (`minChainLength`), recorded from the pinned pack when the board is dealt. The server checks chains against that same value. Every browser reads the minimum from the board it is already polling, so the screen and the server can never disagree.

**What a learner sees** in `round-1:chain-mapping` and `round-2:chain-mapping`:
- **The board.** It shows each card's display label, in a grid of `rows × cols` buttons.
- **Picking.**
  - The first pick can be any card.
  - After that, only the cards touching the last pick, in any of the 8 directions, can be pressed, and they are highlighted.
  - The last pick can be pressed again to take it back.
  - Every other card is disabled, and a short hint says why: "Pick a keyword touching your last one (highlighted)."
  - Each picked card shows its step number, and a line traces the path across the board.
- **The builder.**
  - It lists the steps in order.
  - Between each pair of steps there is an optional box: "How does A lead to B?"
  - A required "The story of your chain" box takes the narrative.
  - Undo takes back the last pick, and Clear empties the chain.
- **Submitting.**
  - "Submit chain" is enabled only when all of these hold:
    - the chain has at least the minimum number of cards
    - the story is not blank
    - this exact chain, or its reverse, has not already been submitted this round
    - the round is still open
  - The round is open while it has time left, during the 5-second grace window after the deadline, and for as long as it is teacher-paced.
  - A hint says what is still missing.
  - After a successful submit, the builder clears and says "Chain submitted. Build another!"
- **My chains.** This list shows the learner's own chains for this round as they arrive, labelled "A → B → C", with their length and status. It is empty at first and says "Chains you submit appear here."
- **When the round closes,** after the deadline and grace window, the builder is disabled and says "Time's up. Wait for your teacher to start peer review."
- **Refusals** from the server are explained in plain words. These include a round that closed in the meantime, a duplicate, a learner who has left, and a chain the server rejects.

**What the teacher sees** in the same phases:
- The same board, read-only.
- A roster with each learner's chain count this round.
- A live list of every chain submitted this round, showing who made it, its path labels, its story and its status. Selecting a chain traces it on the board.
- The existing control bar and timer, unchanged.
- Approve and Reject rulings are not here. They are ticket 09.

## User Stories

### Learner: the board

1. As a learner, I want to see the round's board as soon as the teacher starts the round, so that I can start building.
2. As a learner, I want each card to show its keyword's display label, so that I can read the board.
3. As a learner, I want the same board as everyone else in the class, so that we can review each other's chains fairly later.
4. As a learner, I want a new board in Round 2, so that the second round is a fresh challenge.
5. As a learner, I want to see the minimum number of keywords a chain needs ("Pick at least 4 touching keywords"), so that I know the target before I start.
6. As a learner using a keyboard or screen reader, I want every card to be a labelled button that says its keyword and, once picked, its step number, so that I can build a chain without a mouse.
7. As a learner whose game has no board for this round (a legacy round), I want a plain message instead of an empty grid, so that I'm not confused.

### Learner: picking a chain

8. As a learner, I want to start my chain on any card, so that I can choose where my idea begins.
9. As a learner, I want the cards touching my last pick highlighted, so that I can see where I can go next.
10. As a learner, I want cards that don't touch my last pick to be disabled, so that I can't make an invalid step.
11. As a learner, I want diagonal neighbours to count as touching, so that the board follows the game's rule (Chebyshev-8).
12. As a learner, I want cards already in my chain to be disabled, so that I can't repeat a keyword.
13. As a learner, I want to press my last pick again to take it back, so that I can change my mind quickly.
14. As a learner, I want an Undo button that removes my last pick, so that I can step back without finding the card.
15. As a learner, I want a Clear button that empties my chain, so that I can start over.
16. As a learner, I want each picked card numbered and a line drawn through my path, so that I can see my chain on the board.
17. As a learner, I want a short hint when a card is disabled, so that I understand why.

### Learner: explaining and submitting

18. As a learner, I want my picks listed as numbered steps, so that I can review my chain.
19. As a learner, I want an optional "How does A lead to B?" box between each pair of steps, so that I can explain each link.
20. As a learner, I want a required "The story of your chain" box, so that I explain the chain as a whole.
21. As a learner, I want Submit enabled only when my chain is long enough and my story isn't blank, so that I don't send something that will be refused.
22. As a learner, I want the hint to say what's still missing ("Pick at least N touching keywords." or "Add the story to submit."), so that I know what to do.
23. As a learner, I want to be stopped from submitting the same chain twice, even reversed, so that I don't waste a submission.
24. As a learner, I want my builder cleared after a successful submit, with a "Chain submitted. Build another!" message, so that I can make another chain.
25. As a learner, I want to submit as many different chains as I like in a round, so that I can show everything I see on the board.
26. As a learner, I want Submit disabled while it is sending, so that a double click doesn't submit twice.
27. As a learner, I want my draft kept if a submit fails, so that I don't lose my work.
28. As a learner, I want my draft to start fresh when the round changes, so that a Round 1 draft never leaks onto the Round 2 board.

### Learner: time and refusals

29. As a learner, I want to keep submitting for the 5-second grace window after the clock runs out, so that a last-second submit still counts.
30. As a learner, I want the builder disabled with "Time's up. Wait for your teacher to start peer review." once the round has closed, so that I know submissions are over.
31. As a learner in a teacher-paced round, I want to submit until the teacher moves on, so that there is no hidden deadline.
32. As a learner whose submit arrives after the round closed, I want to be told the round has closed, so that I know why it didn't count.
33. As a learner whose chain was already submitted, I want to be told it's a duplicate, so that I don't try again.
34. As a learner who has left the game, I want to be told I can't submit, so that I'm not confused.
35. As a learner whose chain the server refuses as invalid, I want the server's reason shown, so that I can fix it.
36. As a learner who loses the network, I want a plain error with my draft kept, so that I can try again.

### Learner: my chains

37. As a learner, I want a list of my own chains for this round, so that I can see what I've already submitted.
38. As a learner, I want each of my chains shown as its keywords joined by arrows, with its length and status, so that I recognise it.
39. As a learner, I want my new chain to appear in the list right after I submit, so that I know it arrived.
40. As a learner, I want to see only my own chains while the round is open, so that I'm not influenced by others before peer review. The server enforces this rule.

### Teacher

41. As the teacher, I want the board my class is working on, read-only, so that I can follow their thinking.
42. As the teacher, I want a roster with each learner's chain count this round, so that I can see who is stuck.
43. As the teacher, I want the chains listed as they come in, with who made them, their path and their story, so that I can follow the round live.
44. As the teacher, I want to select a chain and see it traced on the board, so that I can read it spatially.
45. As the teacher, I want the list and counts to update without reloading, about every two seconds, so that I can trust them.
46. As the teacher, I want no way to submit chains myself, so that the round stays the learners'. The server refuses instructor submissions.
47. As the teacher, I want the control bar and timer to stay exactly as they are, so that I can still extend the round or move on to peer review.

### For the people building the app

48. As a developer, I want the chain rules as pure functions of the board size, the current path and a cell, so that they are tested without a browser:
    - touching (Chebyshev-8)
    - which cells can be picked next
    - push or pop
    - Undo and Clear
    - the minimum length
    - the duplicate check, including the reverse
49. As a developer, I want the session state's board typed exactly as the contract describes it, including the new `minChainLength`, so that the views never guess its shape.
50. As a developer, I want the submit and list calls in the sessions API module, with the contract's field names, so that the browser never speaks a dialect of the API.
51. As a developer, I want board and chain fixtures in the shared test support, so that tickets 09, 10 and 12 can build on them.
52. As a developer, I want the OpenAPI contract to say who may submit and that `orthogonal-4` is not yet enforced, so that the next ticket isn't misled.

## Implementation Decisions

### API: the minimum chain length on the dealt board (the one server change)
- **The board records the minimum when it is dealt.**
  - The round board records `minChainLength` at deal time, taken from the Pinned Pack Version. Boards are already copies, so later pack edits never change them, and the minimum joins that copy.
  - It is persisted with the board.
  - A board stored before this change has no recorded value, and reads as the pack default of 4 (`DEFAULT_MIN_CHAIN_LENGTH`).
- **Chain submission checks the board's minimum.**
  - When a chain is submitted against a dealt board, the server checks it against that board's `minChainLength` instead of re-reading the pack.
  - What the screen shows and what the server enforces then come from one value.
  - The legacy path, with no board, keeps today's pack lookup.
- **The contract gains the field.** `BoardGridView` in the OpenAPI contract gains a required integer `minChainLength` (minimum 2). The state projection includes it.
- **`adjacencyRule` is not added to the board.** The server enforces Chebyshev-8 whatever the pack says (research §2, mismatch 1), so the web follows the server.
- **The generated request-schema module** is regenerated if the description edits reach it, as ticket 04 of react-game-setup found. No request shape changes.

### Contract alignment (docs only, shipped with the API change)
- `submitConceptChain`:
  - only a participant's Capability Token may submit (403 `FORBIDDEN_ROLE` otherwise)
  - a chain's shape (its length, its steps and the cells it repeats) is checked before the phase and the deadline, so a malformed late chain gets 422, not 409
  - there is no limit on how many distinct chains a learner may submit
- `BoardConfig.adjacencyRule`: `orthogonal-4` is accepted and stored but not yet enforced. Chains are always checked as Chebyshev-8.
- These mismatches are recorded only, not acted on:
  - the submit route doesn't check `roundNumber` is 1 or 2
  - the narrative is not trimmed
  - the 201 reply omits `stepRationales`
  - adjudication has no phase check (ticket 09)

### Web: the sessions API module
- `PublicSessionState.activeBoard` is typed as the contract's `BoardGridView | null`: `seed`, `rows`, `cols`, `minChainLength`, and `cells[row][col]` = `{ row, col, card: KeywordCard }`. It reuses the existing `KeywordCard` type from the packs module.
- `submitChain(sessionId, roundNumber, { path, narrativeExplanation, stepRationales? })` is `submitConceptChain`.
  - It sends the participant seat's Capability Token.
  - It returns the reply's `chain`.
  - It never sends the deprecated `keywordIds`.
- `listRoundChains(sessionId, roundNumber)` is `listRoundChains`.
  - It sends the seat's Capability Token, for either role.
  - It returns `{ roundNumber, chains }`.
- **The submit body:**
  - `path` is the picked cells as `{ row, col }`.
  - `narrativeExplanation` is trimmed. Submit is blocked locally while it is blank, because the server would accept whitespace.
  - `stepRationales` is sent only when at least one box has text. It is then `path.length - 1` trimmed strings, with `""` for a blank box, as the prototype does.

### Web: hooks
- `useSubmitChain` invalidates the round's chain list on success. The new chain therefore appears without waiting for the next poll.
- `useRoundChains(sessionId, roundNumber)` polls the round's chain list on the same 2-second cadence as the state, only while a chain-mapping view is showing. Learners get their own chains, and the teacher gets every chain.

### Web: domain (chain rules, a new pure module)
- Its inputs are `rows`, `cols`, the current path of `{ row, col }`, and a cell.
- It answers these questions:
  - **touching:** `max(|Δrow|, |Δcol|) === 1`
  - **pickable cells:**
    - every cell when the path is empty
    - otherwise the in-bounds cells touching the last pick that are not already in the path
    - plus the last pick itself, which pops it
  - **press:** push if pickable, pop if the cell is the last pick, otherwise no change
  - **Undo and Clear**
  - **long enough:** `path.length ≥ minChainLength`
  - **same chain:** equal paths, or one is the reverse of the other
  - **labels:** a path's labels from the board (`card.displayLabel`), and a submitted chain's labels from its `path`
- **Submissions open:** not expired, or in the grace window, or instructor-driven. This combines helpers the phase-timer module already has, and lives beside them.

### Web: views
- A chain-mapping view replaces "coming soon" for both chain-mapping phases.
  - The learner layout and the teacher layout are chosen by the seat's role.
  - It receives `{ screen, state, seat }` like the other views.
  - It is keyed by `roundViewKey`, so the draft resets on every phase or round change, which covers user story 28.
- **The learner layout:**
  - The board is a grid of buttons.
    - Each card has an accessible label: the keyword and, once picked, its step number.
    - Each card has `aria-pressed`.
    - A card that can't be picked is disabled, and the cards touching the last pick get the highlight class.
    - An SVG line traces the path.
  - The builder holds the numbered steps, one rationale input per link and the story textarea, with Submit, Undo and Clear. A hint and a status message sit in polite live regions.
  - My chains lists the learner's chains for this round.
  - When the round closes, every builder control is disabled and the closed message is shown.
- **The teacher layout:**
  - the board, read-only
  - the roster with chain counts, counted from the round's chain list by `participantId`, using the state's participants for names and "(left)"
  - the live chain list, in which selecting a chain traces it on the board
  - no ruling controls
- **Refusals in learner words:**
  - 409 `PHASE_CLOSED_FOR_SUBMISSIONS`: "The round has closed."
  - 409 `CHAIN_ALREADY_SUBMITTED`: "You've already submitted this chain."
  - 403 `PARTICIPANT_HAS_LEFT`: "You've left this game."
  - 422 `CHAIN_TOPOLOGY_INVALID`: the server's `details.reason`
  - 409 `CONCURRENT_UPDATE_CONFLICT`: "Try again."
  - a network failure: a plain message, with the draft kept

  A 403 `FORBIDDEN_ROLE` shows the existing "this tab has no seat" screen.
- **No `useEffect` and no `flushSync`** (ADR-0008, the web lint rules). Focus after Undo, Clear or a submit is moved in the event handler or the mutation callback, as react-game-setup 02 and 05 did.

## Testing Decisions

- **A good test here checks only what a learner or teacher can see and what goes over the wire.** It checks the text, which cards are enabled, focus, and the requests the fake fetch records, filtered by method and path. It never checks hook internals or component state. This is the seam the user chose on 2026-11-27, the same one react-game-setup used.
- **One domain test for the chain rules:**
  - touching at corners, edges and the middle
  - the pickable cells for an empty path, a path in a corner, and a path that has used up its neighbours
  - push, pop, Undo and Clear
  - the minimum length
  - the same chain forward and reversed
  - labels from the board

  Prior art is the session-phase and phase-timer domain tests.
- **Rendered screens over the fake fetch.** The board and chain fixtures are added to the shared session fixtures, with an `activeBoard` override on the session-state builder. There are three groups of cases:
  - **Learner build and submit.**
    - The board renders the labels, and non-touching and repeated cards are disabled.
    - Pressing the last pick pops it, and Undo and Clear work.
    - Submit is disabled below the board's `minChainLength` and while the story is blank.
    - The submit body is exactly as decided, including the rationale rule, and is sent with the participant's token to the active round's path.
    - After the 201 the builder clears, the message shows, and the list is refetched.
    - A duplicate (forward or reversed) is blocked locally.
    - Each refusal is shown in learner words, with the draft kept.
  - **Time.** With the faked clock:
    - Submit works during the 5-second grace window.
    - After it, the builder is disabled with the closed message.
    - A 409 after the deadline shows "The round has closed."
    - A teacher-paced round stays open.
  - **Teacher.**
    - The board is read-only.
    - The roster counts come from the chain list.
    - The live list shows chains with names and labels.
    - Selecting a chain traces it.
    - There are no submit controls.
- **Backend, for the API change:**
  - a domain or use-case test that a dealt board records the pinned pack's `minChainLength`, and that submission checks against the board's value
  - a projection test that the state's board carries it
  - the legacy board fallback

  Use the existing BDD scenario style for the session journey, extended by one step that asserts `activeBoard.minChainLength`. Run only that feature, on `dev:local`, one at a time.
- **The live check** is new features in `verify-diabe-teach-web`, added through `maintain-verification-skill`. It runs in two browser contexts against `dev:local` plus `dev:prototype`, with no `VITE_API_KEY`:
  1. The teacher starts a game and advances to Round 1.
  2. The learner builds and submits a chain.
  3. The teacher's list and count show it within about 2 seconds.
  4. A duplicate is blocked.
  5. After the deadline and grace window, the learner's builder closes.

## Out of Scope

- **Approving and rejecting chains, peer votes and the Instructor Final Ruling:** ticket 09. This includes the "Chains to review" filter.
- **Round Summary standings:** ticket 10.
- **Results:** ticket 12.
- **Solo play and the one-token solo seat:** ticket 13.
- **Honouring `orthogonal-4`**, on the server or in the web.
- **A per-game minimum chain length or board size chosen at Setup.** The API has no field for either.
- **Editing or deleting a submitted chain.** The API has no call for it.
- **Showing Round 1's board during Round 2.** The state exposes only the active board.
- **A server-side fix** for the `roundNumber` parse, narrative trimming, `stepRationales` in the 201 reply, or the adjudication phase check. These are recorded under Further Notes.
- **Correcting a wrong browser clock.** Clock skew is out of scope, as it was for the phase timer.

## Further Notes

- Of the seven mismatches between the contract and the code in the research note:
  - Two are corrected in the contract: submission is participant-only, and `orthogonal-4` is not enforced.
  - One is clarified in the contract: the shape of a chain is checked before the phase and the deadline.
  - The other four are recorded here for later tickets: `roundNumber` is parsed with `parseInt`, the narrative is not trimmed, the 201 reply omits `stepRationales`, and adjudication has no phase check (ticket 09).
- The learner's own-chains rule (a learner sees only their own chains until peer adjudication) is enforced by the server's chain list. The web relies on it and does not filter a second time.
- After this spec, the umbrella ticket 08 points here, and its domain test name and view name are superseded by this spec's descriptions.
