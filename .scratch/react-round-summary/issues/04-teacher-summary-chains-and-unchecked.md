# 04: The teacher's summary shows the chains and what was never checked

**What to build:** The instructor seat's round summary adds:
- **The board,** read-only.
- **"Chains this round."** Every chain of the round, read-only. It reuses the follow-the-round chain list and cards: author, keywords, story, votes, ruling, and Trace. There is no review panel, ruling form or filter.
- **A To check column** in the standings table: per learner, how many of their chains are still `pending-review` and unlocked.
- **The unchecked note:** "N chains were never checked, so they don't count." when N > 0, in a polite live region.
- **The control bar** is unchanged, with no "+1 min". Next reads "Start Round 2 · new board →" in Round 1's summary, and keeps its existing label in Round 2's.

**Blocked by:** 02 (Everyone sees the round's standings and winner)

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: the To check column per learner, and the unchecked note with the right count; no note when every chain was ruled.
- [x] Screen test: "Chains this round" lists every chain with votes and ruling and traces on the board; there is no ruling form, feedback box or Approve/Reject.
- [x] Screen test: no "+1 min"; the Next label for each summary.
- [x] Manual check, three tabs (two learners and the teacher): the learners submit chains of different lengths, and the teacher approves some and leaves one unchecked. After "Show Round 1 results →", both learners see the standings with their own rows, and the teacher sees To check = 1 and the note. Next starts Round 2.

## Comments

**Built (2026-11-30):**
- `views/RoundSummaryView.tsx`: the instructor seat now gets `TeacherSummary` (same `.main` layout as the learner's). Left column: the shared `StandingsPanel`, now with an optional `toCheck` map that adds a fifth column "To check" (`toCheckCounts(chains).get(id) ?? 0`); then a polite live region with the unchecked note (always in the DOM, empty when nothing was left unchecked); then the trace note and the read-only `ChainBoard`. Aside: "Chains this round", every chain oldest first as a `ChainCard` with `PeerVotes` (now exported from `TeacherReviewPanel.tsx`) and a read-only "🔒 Your ruling: Approved|Not approved — feedback" line once ruled. No filter, feedback box or Approve/Reject. With `activeBoard: null` the board and the chain list are left out (the cards need the board for labels); the standings and note still show.
- Wording choice: the note is the spec's "N chains were never checked, so they don't count." for N ≥ 2, and "1 chain was never checked, so it doesn't count." for one (grammar; the spec only gives the plural).
- The control bar needed no change: the summaries are untimed and have no deadline, so `offersExtend` already hides "+1 min", and the Next labels already come from `session-phase.ts`.
- Tests: ticket 02's teacher test now expects the To check column (a 0 per row). `instructor-extend-end.test.tsx`'s `openGame` stubs `GET …/rounds/1/chains`, which the teacher's summary now reads. The verify map's route table describes the teacher's summary.

**Red → green cycles:**
1. `adds a To check column per learner and says how many chains were never checked` → red (note text not found); green with `TeacherSummary` reading `useRoundChains`, `toCheckCounts` and the `toCheck` column. (The singular branch was written in the same step.)
2. `says one chain was never checked when only one was left` → passed at once (written ahead in cycle 1); proved by breaking the `count === 1` branch (failed), restored.
3. `has no unchecked note when every chain was ruled` → red at first, for a missing wait signal (it waits for a chain card's ruling, which cycle 4 adds); green after cycle 4; proved by removing the zero guard (it then showed "0 chains were never checked…", failed), restored.
4. `lists every chain of the round read-only with its votes and ruling, and traces one on the board` → red (no "Chains this round" heading); green with the aside of `ChainCard` + `PeerVotes` + the read-only ruling, and the board with trace.
5. `offers no +1 min in Round %i's summary, and Next reads %s` (rounds 1 and 2) → passed at once (existing behaviour); proved by making `offersExtend` return true (both failed on "+1 min") and by changing the post-test label (Round 2 failed), restored.

**Manual check (2026-11-30, run `rs04-2026-11-30`, dev:prototype, no `VITE_API_KEY`):** teacher (vapi sign-up, UI sign-in) started a no-timer game on `/setup`; Asha and Bilal joined in two tabs; Asha submitted a 5-keyword chain, Bilal a 4-keyword chain and a second 4-keyword chain (tiles clicked as DOM buttons, stories typed). In peer review the teacher approved Asha's chain and Bilal's first, leaving one unchecked, then pressed "Show Round 1 results →". Teacher tab: "Round 1 winner: Asha", rows `1 | Asha | 5 | 1 | 0`, `2 | Bilal | 4 | 1 | 1`, note "1 chain was never checked, so it doesn't count.", "Chains this round" with 3 read-only cards (no textarea, Approve/Reject or filter), bar "Start Round 2 · new board → End game" (no +1 min); Trace on board pressed Bilal's 4 tiles. Asha's tab: "Asha (you)" row; Bilal's tab: "Bilal (you)" `aria-current`, no To check column or note, My chains with the ruling. Next started Round 2 with a new board. No 4xx/5xx or console errors. Evidence in `.verification/rs04-2026-11-30/round-summary-teacher/`. No BDD run: the server did not change.
