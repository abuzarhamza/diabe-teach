# 03: The learner's summary shows the board and their chains

**What to build:** The learner seat's round summary adds:
- **The round's board,** read-only (`ChainBoard`). It is left out when the round has no board.
- **"My chains" for the round.** It reuses the existing `MyChains` reviewed variant. Each chain shows its status, the class votes ("Class votes: 👍 n · ✋ m"), the vote comments, the teacher's feedback, and "Show on board" / "Hide on board" tracing.
- **The empty state:** "You didn't submit a chain this round."
- **No review controls:** no Approve, Challenge or comment controls.

**Blocked by:** 02 (Everyone sees the round's standings and winner)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: My chains shows status, the tally, comments and the teacher's feedback; there are no vote buttons or comment inputs.
- [ ] Screen test: "Show on board" traces the chain on the read-only board, and "Hide on board" clears it.
- [ ] Screen test: the empty text when the learner has no chain this round; the board is absent for a round without one.
