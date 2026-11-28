# 01: The server enforces the voting rules

**What to build:** The rules for voting on chains are kept by the server, so no client can break them. Each rule applies to `adjudicateConceptChain`:
- **No votes on your own chain.** A `peer-approve` or `peer-challenge` whose voter is the chain's author is refused with a new code, 403 `CANNOT_VOTE_ON_OWN_CHAIN`, `details { chainId }`. The check runs after the token, chain and lock checks, and the vote is not recorded.
- **One vote per learner per chain.** A second vote from the same learner on the same chain replaces the first, taking the new decision, comment and `votedAt`. `peerVotes` holds at most one entry per `voterParticipantId`. Stored chains are not migrated.
- **`ai-evaluate` is the instructor's.** A participant token is refused with 403 `FORBIDDEN_ROLE`. The instructor's call behaves as it does today.

The contract (`docs/api/openapi.yaml`) changes too:
- `ApiErrorCode` gains `CANNOT_VOTE_ON_OWN_CHAIN`, listed under the operation's 403.
- The operation gets a description stating:
  - who may call each action
  - that a vote replaces the voter's earlier vote
  - that an Instructor Final Ruling locks the chain
  - that a locked chain is refused with 409 before the role is checked
  - that the server has no phase or deadline check for votes and rulings
  - that peer votes never change `status`
- `PeerVoteRecord.comment` is documented as possibly absent.

Regenerate the generated request-schema module if these edits reach it (react-game-setup 04).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Use-case/route test: a self-vote gets 403 `CANNOT_VOTE_ON_OWN_CHAIN`, and the chain's `peerVotes` is unchanged.
- [ ] Use-case/route test: a second vote by the same learner leaves one entry, with the new decision and comment; a vote by another learner adds a second entry.
- [ ] Use-case/route test: `ai-evaluate` with a participant token gets 403 `FORBIDDEN_ROLE`; with the instructor token it behaves as before.
- [ ] BDD: `classroom-session-journey` is updated to the replace rule, with one scenario added for the self-vote refusal. That feature alone passes on `dev:local`.
- [ ] Contract and generated-schema tests stay green.
