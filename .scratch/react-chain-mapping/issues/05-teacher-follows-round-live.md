# 05: Teacher follows the round live

**What to build:** During `round-1:chain-mapping` and `round-2:chain-mapping`, an instructor seat sees the mapping view in place of "coming soon":

- **The board,** read-only: no card can be pressed.
- **A roster** with each learner's chain count this round. Counts come from the round's chain list, matched by `participantId`. Names come from the state's participants, and learners who left show "(left)".
- **A live chain list:** every chain submitted this round, polled every 2 s with the instructor's Capability Token. Each entry shows `participantDisplayName`, "A → B → C", the story and the status.
- **Tracing:** selecting a chain traces its path on the board, and selecting it again clears the trace.
- **No submit controls.**

The control bar and timer stay exactly as they are. Approve and Reject, the "To check" filter and peer votes are ticket 09.

**Blocked by:** 03 (Learner submits a chain and sees My chains)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: an instructor seat sees the board with every card disabled, and no Submit, story or rationale controls.
- [ ] Screen test: the roster counts match a chain-list reply with chains from two learners; a departed learner shows "(left)".
- [ ] Screen test: the list shows names, labels and story; selecting a chain marks its cells as traced, and selecting again clears it.
- [ ] Screen test: the chain-list request carries the instructor's Capability Token and is polled.
- [ ] Manual check, in two browser contexts against `dev:local` + `dev:prototype`: a learner submits, and the teacher's list and count show it within about 2 s.
