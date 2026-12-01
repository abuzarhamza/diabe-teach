# 04: The teacher's summary shows the chains and what was never checked

**What to build:** The instructor seat's round summary adds:
- **The board,** read-only.
- **"Chains this round."** Every chain of the round, read-only. It reuses the follow-the-round chain list and cards: author, keywords, story, votes, ruling, and Trace. There is no review panel, ruling form or filter.
- **A To check column** in the standings table: per learner, how many of their chains are still `pending-review` and unlocked.
- **The unchecked note:** "N chains were never checked, so they don't count." when N > 0, in a polite live region.
- **The control bar** is unchanged, with no "+1 min". Next reads "Start Round 2 · new board →" in Round 1's summary, and keeps its existing label in Round 2's.

**Blocked by:** 02 (Everyone sees the round's standings and winner)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: the To check column per learner, and the unchecked note with the right count; no note when every chain was ruled.
- [ ] Screen test: "Chains this round" lists every chain with votes and ruling and traces on the board; there is no ruling form, feedback box or Approve/Reject.
- [ ] Screen test: no "+1 min"; the Next label for each summary.
- [ ] Manual check, three tabs (two learners and the teacher): the learners submit chains of different lengths, and the teacher approves some and leaves one unchecked. After "Show Round 1 results →", both learners see the standings with their own rows, and the teacher sees To check = 1 and the note. Next starts Round 2.
