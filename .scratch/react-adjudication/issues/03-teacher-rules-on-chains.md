# 03: The teacher rules on chains in peer review

**What to build:** In peer-adjudication, the instructor's view (built on the follow-the-round view: read-only board, roster, chain cards with Trace) gains:
- **"Chains to review."** It has a **To check / All** filter, defaulting to To check (`pending-review` and not locked), and empty texts: "Nothing waiting for review." and "No chains submitted yet this round." A note says "Learners vote during peer review. Your ruling is final and locks the chain."
- **Votes on each card.** "Peer votes: 👍 n · ✋ m", counting each voter's latest vote, and each vote's voter name, decision and comment.
- **The ruling form, on each unlocked card.**
  - A required "Feedback for the learner" textarea, then Approve and Reject.
  - The buttons stay disabled while the trimmed feedback is blank, with a hint linked through `aria-describedby`.
  - They send `instructor-approve` or `instructor-reject` with `{ feedback }` (trimmed), using the instructor's Capability Token. `qualityScore` is never sent.
  - The form is disabled while the request is in flight.
- **After a ruling.** The list is refetched, and the card shows "Your ruling: Approved — feedback" with a lock and no form. A polite status says "Chain approved and locked." or "Chain rejected and locked." Focus moves to the ruling summary. Under To check, the chain disappears.
- **The control bar.** "N chains still to check" appears beside Next phase while N > 0, in a polite live region. It does not block Next.
- **Phases.** There is no ruling form in chain-mapping or the round summary.

**Blocked by:** 02 (Learners review classmates' chains and vote)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: the filter defaults to To check and switches to All; the empty texts show.
- [ ] Screen test: the tally and the votes are listed with voter names and comments.
- [ ] Screen test: Approve and Reject stay disabled with blank or whitespace feedback; each sends the exact body with the instructor's token and no `qualityScore`.
- [ ] Screen test: after the refetch, the card shows the ruling and lock and leaves To check; focus is on the summary.
- [ ] Screen test: the "still to check" note counts the To check chains and Next phase stays enabled; there is no ruling form in chain-mapping.
- [ ] Manual check: the teacher approves a learner's real chain with feedback.
