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

**Status:** done

**Spec:** `../spec.md`

- [x] Domain test: shared ranks (1, 1, 3) and a three-way tie; unranked learners in join order; names with "(left)" and the `displayName` fallback; the three winner lines; To check counts.
- [x] Screen test (learner seat): rows in shared-rank order with unranked rows after; the own row has "(you)" and `aria-current`, also when unranked; the winner line in each case.
- [x] Screen test (instructor seat): the same table and winner line; no "(you)" row.
- [x] Screen test: Round 2's summary requests `/rounds/2/standings`; the standings request carries the seat's token and is polled.
- [x] Manual check (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`): after a round with approved chains, both tabs show the winner line and the table.

## Comments

**Built (2026-11-30):**
- `web/src/domain/round-standings.ts` (pure): `standingsTable(standings, participants)` sorts by longest then approved count, gives equal learners the rank of the first of them, appends every other participant in join order with `rank: null`, 0 / 0, and names each row from the state (" (left)" for `leftAt`), falling back to the standing's `displayName` (then "Unknown") only for an id the state lacks. `winnerLine(roundNumber, rows)` gives "Round N winner: X", "Round N: A and B tie" / "A, B and C tie", or "No approved chains this round, so there's no winner". `toCheckCounts(chains)` returns a `Map<participantId, count>` of `isToCheck` chains (learners with none are absent: read as 0) for ticket 04; not used by a view yet.
- API: `getRoundStandings(sessionId, roundNumber)` + `PlayerRoundStanding` / `RoundStandings` types in `sessions-api.ts` (seat token). Hook `useRoundStandings` polls every `SESSION_POLL_MS`, keeps the last data on a failed poll, and clears the seat on a 403 `FORBIDDEN_ROLE` (same shape as `useSessionAnalytics`).
- View `views/RoundSummaryView.tsx` (both roles, `participantId` null for the teacher): banner, then a panel whose `h2` is the winner line, the `table.lb` captioned "Round N results" (existing prototype CSS; own row gets class `me` and `aria-current="true"`), and the footnote. Until the first reply: "Working out the standings…". `SessionShellPage` routes `"round-summary"` to it when `activeRoundNumber` is set (falls back to ComingSoon otherwise), still keyed by `roundViewKey`.
- Fixtures: `roundStanding(rank, learner, longest, approved, ids?)` and `standingsReply(roundNumber, standings?, isFinalized = true)` in `web/tests/support/session-fixtures.ts`.
- Three older tests that open a round summary now stub `GET …/rounds/1/standings` (peer-review, teacher-ruling, instructor-extend-end); the two summary ones now wait for the table instead of the pill.
- The verify map's two "round summaries show coming soon" lines were corrected (SKILL.md route table, learner-join-lobby.md); a full summary recipe is left for the spec's `maintain-verification-skill` pass.

**For tickets 03/04:** split `RoundSummaryView` per role (or wrap it) to add the board, "My chains" and "Chains this round"; the standings panel can stay shared. The To check column should read `toCheckCounts(chains).get(id) ?? 0`; `useRoundChains` will add a second request every test must stub. The winner line is the panel's `h2`, so a new panel heading above it would change the reading order.

**Red → green cycles:**
1. domain `gives learners equal … the rank of the first of them (1, 1, 3)` → red (module missing); green with sort + shared rank.
2. domain `shares rank 1 three ways and gives the next learner rank 4` → passed at once; proved by mutating the shared rank to `i` (failed), restored.
3. domain `lists every other learner … in join order, with no rank and 0 / 0` → red; green by appending unranked participants.
4. domain `names each row from the state, marks learners who left, and uses the standing's name only for a learner missing from the state` → red; green with `learnerName`/`nameOf`.
5. domain `names the one learner at rank 1` → red (no `winnerLine`); green.
6. domain `names a tie when several learners share rank 1` → red ("Round 2 winner: Asha"); green with `nameList`.
7. domain `says there is no winner when nobody has an approved chain` → red ("Round 1 winner: undefined"); green.
8. domain `counts each learner's chains still pending review and not locked` → red; green with `toCheckCounts` over `isToCheck`.
9. screen `shows the learner every classmate: ranked rows in shared-rank order, then unranked learners in join order` → red (no table, "coming soon"); green with API call, hook, view and routing.
10. screen `marks the learner's own row as current when unranked/ranked` → red; green with `aria-current`.
11. screen `puts the winner line above the table` (3 cases) → red; green with the `h2`.
12. screen `shows the teacher the same winner line and table, with no row marked as theirs` → passed at once; proved by routing only participant seats to the view (failed), restored.
13. screen `asks for Round 2's standings … with the seat's token, and polls them` → passed at once; proved by hard-coding round 1 in the hook (failed) and by `refetchInterval: false` (failed), restored.
14. screen `shows a failed read in the banner and tries again on the next poll` and `shows the no-seat screen on a 403 FORBIDDEN_ROLE` → passed at once; proved by dropping the banner sentence and the `clearSeat` call (each failed), restored.

**Manual check (2026-11-30, run `rs02-2026-11-30`, dev:prototype, no `VITE_API_KEY`):** teacher on `/setup` (no timers), Asha and Bilal joined in two tabs; Asha submitted 4 keywords, Bilal 5; the teacher approved both in peer review and pressed "Show Round 1 results →". All three tabs showed "Round 1 winner: Bilal" above "Round 1 results": `1 | Bilal | 5 | 1`, `2 | Asha | 4 | 1`, with "(you)" + `aria-current` on each learner's own row and none for the teacher; `GET …/rounds/1/standings -> 200`, no console errors. Evidence in `.verification/rs02-2026-11-30/round-summary/`. No BDD run: the server did not change.

