# Spec: Round Summary standings in the React web app

**Status:** ready-for-agent
**Supersedes:** the "What to build" and acceptance criteria of `.scratch/react-web-ui/issues/10-round-summary-view.md` (that ticket now points here).
**Depends on:** react-web-ui 09, delivered as react-adjudication 01–04 and done as of `b194568`.
**Research:** `.scratch/research/round-summary-api-contract.md`, as of `14cff09`. It builds on the adjudication, results, chain-mapping and game-setup notes in `.scratch/research/`.
**Decided by the user on 2026-11-30:**
- **Every learner listed.** Ranked learners come first. The rest show as 0 / 0, and learners who left are marked "(left)".
- **Shared ranks and a winner line.** Tied learners share a rank, and the table opens with a winner line following the paper's rule.
- **Board and chains, read-only.** The summary keeps the round's board and chains alongside the standings.
- **A small server fix.** The standings route refuses a round other than 1 or 2, and "+1 min" is refused in a round summary.
- **The same test seam** as react-adjudication and react-results.

Ticket 06 (Pre-test / Post-test) was dropped on 2026-11-30. The Round 2 summary's Next button still leads to the `posttest` phase. What happens there is a separate decision (see Further Notes).

## Problem Statement

When the teacher presses "Show Round 1 results →", everyone sees "Round 1: results" and "This part of the game is coming soon", and the same happens after Round 2.

The round's result was the point of the round. In the source paper, the winner has the longest approved chain, and a tie goes to whoever has the most approved chains. But nobody can see:
- who won
- where they placed
- how their chains fared

The teacher can't announce a winner or show the class what was approved before the next round starts.

The API's standings have three problems for this screen:
- **Missing learners.** A learner with no approved chain is left out entirely, so the classmates who most need encouragement can't find their own row.
- **Arbitrary tie order.** Learners equal on both measures get different ranks (1 and 2), in submission order, which looks like a ranking the rules don't support.
- **Two holes in the route.** It accepts any round number, and "+1 min" would put a deadline on a round summary, which is meant to have none.

## Solution

### Server: two small fixes
- **Round number.** The standings route refuses a round number other than 1 or 2 with 400 `INVALID_REQUEST_BODY`, `details { field: "roundNumber" }`, the same way the chain-list route does.
- **No "+1 min" in a summary.** Extending a phase in `round-1:round-summary` or `round-2:round-summary` is refused with 409 `PHASE_HAS_NO_TIMER`, so a summary never gets a deadline.
- **Contract.** The OpenAPI contract documents both, and also states:
  - what `isFinalized` means
  - that tied learners get consecutive ranks in submission order
  - that learners with no approved chain are absent

### What both roles see in `round-N:round-summary`

**Round N results**, a standings table:
- **Columns:** `#`, Learner, Longest chain, Approved chains.
- **Order:**
  - Learners with an approved chain come first, ranked by the longest approved chain, then the number of approved chains.
  - Equal learners share a rank, for example 1, 1, 3.
  - Every other learner in the session follows as "0 / 0", without a rank.
- **Names** come from the session's participant list. Learners who left are marked "(left)", and the seat's own row is highlighted with "(you)".
- **Winner line**, above the table:
  - "Round 1 winner: Asha", or "Round 1: Asha and Bilal tie" when several learners share rank 1.
  - "No approved chains this round, so there's no winner" when nobody was approved.
- **Footnote:** "Ranked by longest approved chain, then number of approved chains."

**The round's board, read-only.** Choosing "Show on board" on a chain traces it there.

### The learner also sees
**"My chains"** for the round:
- status
- class votes
- vote comments
- the teacher's feedback

There are no vote controls. When the learner submitted nothing, it says "You didn't submit a chain this round."

### The teacher also sees
**"Chains this round"**, read-only, with the existing chain cards: author, keywords, story, votes and ruling. There is no ruling form.

When any chain was left unruled, a note says "N chains were never checked, so they don't count." The table also gains a **To check** column per learner.

### Controls
The control bar is unchanged:
- "Start Round 2 · new board →" in Round 1's summary
- the existing label in Round 2's summary
- End game

There is no "+1 min" and no timer.

## User Stories

### Everyone in the game

1. As anyone in the game, I want the round's standings when the teacher shows the round's results, so that I know how the round went.
2. As anyone in the game, I want a clear winner line that follows the game's rule, so that the result needs no explaining.
3. As anyone in the game, I want tied learners to share a rank and a tie at the top named as a tie, so that the table never ranks equal results differently.
4. As anyone in the game, I want each row to show the longest approved chain and the number of approved chains, so that I can see why the order is what it is.
5. As anyone in the game, I want a one-line note on how the ranking works, so that nobody argues about it.
6. As anyone in the game, I want a plain message when nobody had an approved chain, so that an empty winner line makes sense.
7. As anyone in the game, I want learners who left marked "(left)", so that the table matches the room.
8. As anyone in the game, I want the round's board shown read-only, with any listed chain traceable on it, so that I can see the chains that won.
9. As anyone in the game, I want the Round 2 summary to show Round 2's standings only, so that each round stands on its own (the paper names a winner per round).
10. As anyone in the game, I want the summary to update by itself if a result changes, so that it's never stale.
11. As a screen-reader user, I want the standings as a real table with column headers, and the winner line read first, so that I can follow the result.

### Learner

12. As a learner, I want to find my own row, highlighted with "(you)", even when none of my chains was approved, so that I always know where I stand.
13. As a learner with no approved chain, I want my row to show 0 longest and 0 approved without a rank, so that I'm included but not misranked.
14. As a learner, I want my chains for the round with their status, the class votes, comments and the teacher's feedback, so that I learn why each one counted or didn't.
15. As a learner who submitted nothing, I want "You didn't submit a chain this round.", so that the empty list makes sense.
16. As a learner, I want no vote buttons in the summary, so that I know review is over.

### Teacher

17. As the teacher, I want the same standings and winner line as the class, so that I can announce the result.
18. As the teacher, I want every chain of the round listed read-only with its votes and ruling, so that I can talk the class through good examples.
19. As the teacher, I want a To check column and a note when chains were never ruled, so that I know some learners lost chains to time.
20. As the teacher, I want no ruling form in the summary, so that the result I announce can't shift under me.
21. As the teacher, I want the Next button to say where it goes ("Start Round 2 · new board →"), so that I move on with confidence.
22. As the teacher, I want no "+1 min" in the summary, so that I'm never offered a control that has no meaning there.

### For the people building the app and the API

23. As a developer, I want the standings route to refuse a round other than 1 or 2, so that a bad request can't look like an empty round.
24. As a developer, I want extending a round summary refused, so that a summary never gains a deadline.
25. As a developer, I want the contract to define `isFinalized`, the server's tie order and who is absent, so that clients don't guess.
26. As a developer, I want the standings call in the sessions API module, typed from the contract, so that views never guess its shape.
27. As a developer, I want the shared ranks, the winner line, the unranked learners and the To check counts as pure functions, so that they are tested without a browser.
28. As a developer, I want standings fixtures in the shared test support, so that later screens can reuse them.

## Implementation Decisions

### API: the server fix
- **Standings route.** It parses `roundNumber` as the chain-list route does. A value that is not `1` or `2` gets 400 `INVALID_REQUEST_BODY` with `details { field: "roundNumber", reason }`.
- **Extend phase.** It refuses `round-1:round-summary` and `round-2:round-summary` with 409 `PHASE_HAS_NO_TIMER`, as it already does for an instructor-driven phase, and for the same reason: the phase has no deadline to move. `completed` keeps its existing 409 `SESSION_ALREADY_COMPLETED`.
- **Contract (`docs/api/openapi.yaml`):**
  - `getRoundStandings` gains the 400. Its description states:
    - `isFinalized` is true from that round's summary on, and means the round's play is over, not that the list is frozen: the server still accepts rulings in any phase
    - learners with no approved chain are absent
    - learners equal on both keys get consecutive ranks in the order of their first approved chain
    - `displayName` is always a string, `"Unknown"` when missing
    - `cumulativeRationaleScore` is not computed
  - `extendSessionPhase` documents the summary refusal.
  - The generated request-schema module is regenerated if the edits reach it.
- **Recorded only:** the `extendPhase` change needs no web change, since the web never offers "+1 min" in a summary.
- **Already in the contract (2026-11-30, the spec's commit):** the user asked for the OpenAPI to be updated with the spec, so the facts true today were written into `docs/api/openapi.yaml` then: the `getRoundStandings` description (who is absent, left learners still rank, tie order), `isFinalized`'s meaning, `displayName`'s "Unknown" fallback, and `cumulativeRationaleScore` being reserved. The 400 for a bad round number and the summary refusal of `extendSessionPhase` are added to the contract **with** the server change, so the contract never claims behaviour the code doesn't have yet.

### Web: API and hooks
- **API call.** `getRoundStandings(sessionId, roundNumber)` uses the seat's Capability Token. It is typed from the contract: `RoundStandings { roundNumber, isFinalized, standings: PlayerRoundStanding[] }`.
- **Hook.** `useRoundStandings(sessionId, roundNumber)` polls on the existing 2-second cadence while the summary shows. The view also uses the existing `useRoundChains` and the state's `participants`.

### Web: domain (a pure standings module)
- **Shared ranks:**
  - Order the API's standings by longest approved chain, then by approved count, both descending.
  - Learners equal on both share the rank of the first of them (standard competition ranking: 1, 1, 3).
  - The server's own `rank` is ignored for display.
- **Unranked learners.** Every participant in the state who isn't in the standings, in join order, with 0 / 0 and no rank.
- **Names.** Every row takes its name from `state.participants` by `participantId`, with "(left)" when `leftAt` is set (the `round-roster` rule). The standing's `displayName` is used only when the participant isn't in the state.
- **Winner line:**
  - every learner sharing rank 1: one name means a winner, several names mean a tie
  - "no approved chains" when the standings are empty
- **To check, per learner.** The number of the learner's chains still `pending-review` and unlocked, from the round's chain list, using `isToCheck` from the adjudication domain. The round's total feeds the teacher's note.

### Web: views
- **Routing.** `SessionShellPage` routes view `"round-summary"` by role, keyed by `roundViewKey`.
- **Standings table.** A real `<table>` with a caption "Round N results" and column headers. The own row is marked `aria-current="true"` and "(you)". Unranked rows show "—" in `#`.
- **The learner's screen:**
  - the read-only board (`ChainBoard`)
  - the standings and the winner line
  - "My chains", reusing the existing `MyChains` with its reviewed variant: votes, comments and teacher feedback, with no vote controls
- **The teacher's screen:**
  - the read-only board
  - the standings, with the To check column, and the winner line
  - "Chains this round", reusing the follow-the-round view's chain list and trace without the review panel or ruling form
  - the unchecked note
- **Board.** When the round has no board (a legacy round), the board is left out, as the existing views already do.
- **Errors.** A failed standings fetch shows the banner and retries on the poll. A 403 `FORBIDDEN_ROLE` shows the existing no-seat screen.
- **Lint rules.** No `useEffect`, no `flushSync`.

## Testing Decisions

- **What a good test checks:** only what a learner or teacher can see (table cells, the winner line, names and marks) and the requests the fake fetch records. It never checks hook internals. This is the seam the user confirmed on 2026-11-30. Since `a171833`, every request needs a reply, so tests stub the standings, the chain list and the state.
- **Backend tests,** in the existing style (`tests/functions/get-standings.test.ts`, extend-phase tests):
  - a round number of 3, or one that isn't a number, gets 400; 1 and 2 still work
  - the count tie-break: equal longest, more approved ranks first
  - equal on both keys gives consecutive ranks in order of first approved chain
  - `isFinalized` false in mapping, true in the summary
  - a learner who left still ranks
  - extending in either round summary gets 409 `PHASE_HAS_NO_TIMER`, and extending a timed round phase still works
  - the contract and generated-schema tests stay green
  - the BDD session journey gains one step for the standings 400 (or the extend refusal), run alone on `dev:local`
- **Domain test:**
  - shared ranks (1, 1, 3), including a three-way tie
  - unranked learners in join order
  - names, including "(left)" and the `displayName` fallback
  - each winner line: one winner, a tie at the top, no approved chains
  - To check counts
- **Rendered screens over the fake fetch:**
  - **Learner:**
    - the table in shared-rank order with unranked rows after
    - the own row marked "(you)", including when unranked
    - the winner line, all three cases
    - "My chains" with votes and feedback, and no vote buttons
    - the empty "My chains" text
    - the board traces a chain
    - Round 2 requests `/rounds/2/standings`
  - **Teacher:**
    - the To check column and the unchecked note
    - "Chains this round" read-only, with no ruling form
    - no "+1 min"
    - the Next label for each summary
- **Live check:** new features in `verify-diabe-teach-web`, added through `maintain-verification-skill`, on `dev:prototype`, no `VITE_API_KEY`, three tabs:
  1. Two learners submit chains of different lengths.
  2. The teacher approves some and leaves one unchecked.
  3. The teacher shows Round 1 results.
  4. Both learners see the standings and the winner line, and their own rows.
  5. The teacher sees To check = 1 and the note.
  6. Next starts Round 2.

## Out of Scope

- **Ruling or voting in the summary.** The user ruled this out for ticket 09, and this spec keeps it.
- **A whole-game winner or cumulative standings across rounds.** The API has none, and the paper names a winner per round.
- **Showing Round 1's standings in the Round 2 summary or in Results.**
- **Ties broken by name.** This was the prototype's rule. The paper has no third key, so this spec shares the rank instead.
- **`cumulativeRationaleScore`.** It is never computed.
- **What the class sees after the Round 2 summary,** in `posttest`, now that ticket 06 is dropped. See Further Notes.

## Further Notes

- **The research note's seven mismatches between contract and code:**
  - Fixed by the server change: (1) the round number is not validated, and (6) "+1 min" works in a summary.
  - Documented in the contract: (2) `displayName`, (3) `cumulativeRationaleScore`, (4) `isFinalized`, and (5) the server's tie order.
  - Recorded only: (7) standings are open to learners in any phase. They are non-empty during mapping only if the teacher rules then, which the web doesn't offer.
- **The Round 2 summary's Next button** is labelled "Start the post-test →" and leads to `posttest`. Ticket 06 is dropped, so the web shows "coming soon" there until the teacher presses Next again. The user has a pending choice on whether to skip or hide the post-test (2026-11-30). This spec leaves the label alone, so that choice stays in one place.
- **Through the web, the standings don't change once the summary starts:** the web offers no ruling there. Polling stays anyway, so a ruling made through the API, or later, still shows up.
