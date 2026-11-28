# 02: Learners review classmates' chains and vote

**What to build:** In `round-1:peer-adjudication` and `round-2:peer-adjudication`, a learner seat sees the peer-review view in place of "coming soon".

**What the learner sees:**
- The round's board, read-only.
- **Review classmates:** every chain in the round's list whose `participantId` is not the seat's. A note above it reads "Approve chains whose story holds up at every link. Challenge any weak step and say why." When there are none, it says "No classmate chains this round."
- **Each card:** the author · length, the status, "A → B → C", the story, and any non-blank link reasons. "Show on board" traces the chain on the board.
- **Each unlocked card** also has:
  - an optional comment input ("Say which link is weak")
  - 👍 Approve and ✋ Challenge, each with an accessible name that includes the author, and `aria-pressed` set from the learner's latest vote

**Voting:**
- A vote sends `peer-approve` or `peer-challenge` with the participant's Capability Token. A non-blank comment is trimmed and sent; a blank one is left out.
- Voting again sends the other action.
- While sending, both buttons are disabled.
- On success the round's chain list is refetched, and a polite status says "Vote recorded: approve." or "Vote recorded: challenge."
- Vote controls appear only in peer-adjudication, never in chain-mapping or the round summary.

**Code:**
- **API module:** `adjudicateChain`, and the chain list typed with `verdict` and `peerVotes` from the contract.
- **Domain module:** my latest vote, the tally (each voter's latest vote only), classmates' chains, To check, ruled, and the unchecked count.
- **Tests:** vote and verdict fixtures in the shared session fixtures. The view reuses the existing read-only board, tracing and chain card; it does not fork them.

**Blocked by:** 01 (The server enforces the voting rules)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: the latest vote; the tally, including a stored chain with duplicate votes from one voter; To check; ruled; classmates' chains; the unchecked count.
- [ ] Screen test: the learner's own chains are absent; the empty text shows.
- [ ] Screen test: Approve and Challenge send the exact body to the exact path with the participant's token; a trimmed comment is sent; a blank one omits the key.
- [ ] Screen test: the pressed state follows the latest vote in the list; changing a vote sends the other action; the buttons are disabled while pending; the status message shows.
- [ ] Screen test: there are no vote controls in chain-mapping or the round summary.
- [ ] Manual check (verify-diabe-teach-web, `dev:prototype`, no `VITE_API_KEY`): a learner votes on a classmate's real chain, and then changes the vote.
