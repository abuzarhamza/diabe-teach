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

**Status:** done

**Spec:** `../spec.md`

- [x] Use-case/route test: a self-vote gets 403 `CANNOT_VOTE_ON_OWN_CHAIN`, and the chain's `peerVotes` is unchanged.
- [x] Use-case/route test: a second vote by the same learner leaves one entry, with the new decision and comment; a vote by another learner adds a second entry.
- [x] Use-case/route test: `ai-evaluate` with a participant token gets 403 `FORBIDDEN_ROLE`; with the instructor token it behaves as before.
- [x] BDD: `classroom-session-journey` is updated to the replace rule, with one scenario added for the self-vote refusal. That feature alone passes on `dev:local`.
- [x] Contract and generated-schema tests stay green.

## Comments

- Built: `CannotVoteOnOwnChainError` (403 `CANNOT_VOTE_ON_OWN_CHAIN`, `details { chainId }`, mapped in `domain-error.middleware.ts`). In `AdjudicateConceptChainUseCase` the peer-vote order is now: token session → chain (404) → lock (409) → role (403 `FORBIDDEN_ROLE`) → self-vote (403 `CANNOT_VOTE_ON_OWN_CHAIN`) → has-left (403 `PARTICIPANT_HAS_LEFT`) → record. `ai-evaluate` now needs the instructor role (403 `FORBIDDEN_ROLE` "Only instructors can request an AI evaluation.").
- One vote per learner: `ConceptChain.addPeerVote` replaces the voter's earlier entry **in place** (same index, new decision, comment and `votedAt`), so a learner's vote keeps its position in `peerVotes`. Stored chains with duplicates are not migrated; the web should still read the latest vote per voter defensively for old data.
- Contract: `adjudicateConceptChain` has a `description` (who may call each action, replace rule, lock, 409-before-role, no phase or deadline check, peer votes never change `status`). Its 403 is now inline (FORBIDDEN_ROLE / CANNOT_VOTE_ON_OWN_CHAIN / PARTICIPANT_HAS_LEFT) instead of the shared `ParticipantWriteForbiddenError`. `ApiErrorCode` gains `CANNOT_VOTE_ON_OWN_CHAIN`. `PeerVoteRecord.comment` says the key may be absent. Running `npm run generate:request-schemas` left `request-schemas.generated.ts` unchanged (none of the edited parts is a request body). `docs/api/api-docs.html` is built from Bruno, not the OpenAPI file, so it was not regenerated.
- Tests: three new route tests in `tests/functions/adjudicate-chain.test.ts`. `session-write-conflict.test.ts` "records both of two peer votes…" had Alice voting on her own chain; it now uses a chain by a third learner, Carol (`toChainMappingWithCarolsChain`).
- BDD: `classroom-session-journey` has Bob's approve then challenge leaving one `challenge` vote with the new comment, and a new scenario "A learner cannot vote on their own chain". 29/29 scenarios pass on `dev:local`.
- For tickets 02–04: the refusal sentence for `CANNOT_VOTE_ON_OWN_CHAIN` is still to be written (the UI should hide own chains anyway). `ai-evaluate` is now instructor-only and still writes `qualityScore: 75`.
