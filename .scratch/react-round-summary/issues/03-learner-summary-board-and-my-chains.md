# 03: The learner's summary shows the board and their chains

**What to build:** The learner seat's round summary adds:
- **The round's board,** read-only (`ChainBoard`). It is left out when the round has no board.
- **"My chains" for the round.** It reuses the existing `MyChains` reviewed variant. Each chain shows its status, the class votes ("Class votes: 👍 n · ✋ m"), the vote comments, the teacher's feedback, and "Show on board" / "Hide on board" tracing.
- **The empty state:** "You didn't submit a chain this round."
- **No review controls:** no Approve, Challenge or comment controls.

**Blocked by:** 02 (Everyone sees the round's standings and winner)

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: My chains shows status, the tally, comments and the teacher's feedback; there are no vote buttons or comment inputs.
- [x] Screen test: "Show on board" traces the chain on the read-only board, and "Hide on board" clears it.
- [x] Screen test: the empty text when the learner has no chain this round; the board is absent for a round without one.

## Comments

**Built (2026-11-30):**
- `views/RoundSummaryView.tsx` is split: `StandingsPanel` (banner + the standings panel from 02, unchanged, shared by both roles) and `LearnerSummary` for a participant seat. The teacher still gets the standings panel alone (ticket 04 adds its chains, To check column and note).
- Learner layout (`.main`): left column = standings panel first (so the winner line `h2` is still the first heading a screen reader reaches), then a polite note ("Pick one of your chains to see it on the board" / "Showing your chain") and the read-only `ChainBoard`; aside = `MyChains` with `reviewed`, `emptyText="You didn't submit a chain this round."`, filtered to the seat's own chains from `useRoundChains` (polled every 2 s). With `activeBoard: null` both the board and My chains are left out (My chains needs the board for its labels); the standings still show.
- `MyChains` gained optional `tracedId` / `onTrace(chainId)`: when `onTrace` is passed each chain gets a "Show on board" / "Hide on board" button and the traced card gets `sel`. Peer review and chain mapping don't pass it, so they are unchanged. The traced chain is held as a chain id, so a chain gone from the list traces nothing.
- Tests: `openSummary` in `round-summary.test.tsx` now stubs `GET …/rounds/N/chains` (empty) by default and takes a `state` override. No other test needed a new stub (the summary tests in peer-review/teacher-ruling/instructor-extend-end already stub the chain list or use a teacher seat).
- Verify map: the SKILL.md route table's round-summary entry now describes the learner's board and My chains.

**For ticket 04:** reuse `StandingsPanel` and the same `.main` layout; `useRoundChains` is already polled in the learner branch only, so the teacher branch must add it (and its tests stub `GET …/rounds/N/chains`, which `openSummary` already does).

**Red → green cycles:**
1. `lists the learner's own chains with status, class votes, comments and the teacher's feedback, and no review controls` → red (no "My chains" heading); green by routing participant seats to `LearnerSummary` with `useRoundChains` + `MyChains reviewed`.
2. `traces one of the learner's chains on the read-only board with Show on board, and Hide on board clears it` → red (no `group` "Board"); green with the read-only `ChainBoard` and the optional trace toggle on `MyChains`.
3. `says the learner didn't submit a chain this round when none of the round's chains is theirs` → passed at once (the empty text came with cycle 1); proved by changing the `emptyText` (failed: text not found), restored.
4. `leaves the board out of a round that has none, and still shows the standings` → passed at once; proved by rendering the board unconditionally with a stand-in board (failed: Board group not null), restored.

**Manual check (2026-11-30, run `rs03-2026-11-30`, dev:prototype, no `VITE_API_KEY`):** game created and advanced with `vapi` (no timers); Asha joined in Chrome and built a 4-keyword chain in the UI; Bilal (vapi) voted approve with "Clear story" and the teacher (vapi) approved with "Every link holds."; at `round-1:round-summary` Asha's tab showed "Round 1 winner: Asha", rows `1 Asha (you) 4 1` / `— Bilal 0 0`, the 49-tile board all disabled, and My chains "Approved · teacher ruling 🔒", "Class votes: 👍 1 · ✋ 0", "Bilal: Clear story", "Teacher: Every link holds.", with no vote buttons or text inputs. "Show on board" pressed the four tiles as steps 1–4 and set the note to "Showing your chain"; "Hide on board" cleared them. Chains polled `-> 200`, no console errors. Evidence in `.verification/rs03-2026-11-30/round-summary-learner/`. No BDD run: the server did not change.

