# 02: Everyone sees the round's standings and winner

**What to build:** In `round-1:round-summary` and `round-2:round-summary`, both seats see the summary view in place of "coming soon". It is routed by view `"round-summary"` and keyed by `roundViewKey`.

**The winner line** sits above the table:
- one learner at rank 1: "Round N winner: Asha"
- several learners sharing rank 1: "Round N: Asha and Bilal tie"
- no approved chains: "No approved chains this round, so there's no winner"

**The table** is a real `<table>` captioned "Round N results":
- **Columns:** `#`, Learner, Longest chain, Approved chains.
- **Ranked learners:**
  - Each row comes from the API's standings, ordered by longest approved chain, then approved count.
  - Equal learners share the rank of the first of them (1, 1, 3). The server's `rank` is not displayed.
- **Unranked learners:** every other participant in the state follows in join order, with "—", 0 and 0.
- **Names:** taken from `state.participants`, with "(left)" when `leftAt` is set. The standing's `displayName` is used only for an id missing from the state.
- **The viewer's own row:** marked "(you)" and `aria-current="true"`, including when it is unranked.
- **Footnote:** "Ranked by longest approved chain, then number of approved chains."

**Behind the screen:**
- **API:** `getRoundStandings(sessionId, roundNumber)` uses the seat's Capability Token, with types from the contract. `useRoundStandings` polls every 2 s while the summary shows, for the state's `activeRoundNumber`.
- **A pure standings module:**
  - shared ranks
  - unranked learners
  - names
  - the winner line
  - per-learner To check counts from the chain list (for 04), using `isToCheck`
- **Errors:** a failed fetch shows the banner and retries on the poll. A 403 `FORBIDDEN_ROLE` shows the no-seat screen.
- **Fixtures:** standings fixtures go in the shared session fixtures.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: shared ranks (1, 1, 3) and a three-way tie; unranked learners in join order; names with "(left)" and the `displayName` fallback; the three winner lines; To check counts.
- [ ] Screen test (learner seat): rows in shared-rank order with unranked rows after; the own row has "(you)" and `aria-current`, also when unranked; the winner line in each case.
- [ ] Screen test (instructor seat): the same table and winner line; no "(you)" row.
- [ ] Screen test: Round 2's summary requests `/rounds/2/standings`; the standings request carries the seat's token and is polled.
- [ ] Manual check (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`): after a round with approved chains, both tabs show the winner line and the table.
