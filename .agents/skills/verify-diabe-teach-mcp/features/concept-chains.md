# Concept Chains and adjudication

During a Gameplay Round, learners submit Concept Chains on the server-dealt board, peer learners vote approve or challenge during Peer-Adjudication (refused on their own chains), the instructor requests AI evaluation or issues a locking Instructor Final Ruling, and standings reflect approved chains.

## Sub-features

- `mcp-chain-submit` submits an adjacent path of at least the pack's minimum length and resolves Keyword Cards from the server board.
- `mcp-chain-visibility` hides classmates' chains from learners during Chain-Mapping while showing them to the instructor.
- `mcp-chain-adjudication` supports `peer-approve`/`peer-challenge` (participant, non-author only), `ai-evaluate`, and locking `instructor-approve`/`instructor-reject` (`ADJUDICATION_LOCKED_BY_INSTRUCTOR` on subsequent changes).
- `mcp-round-standings` returns ranked approved chains for Gameplay Round 1 or 2.

## How to get to it (user POV)

- MCP tools: `submit_concept_chain`, `list_round_chains`, `adjudicate_concept_chain`, and `get_round_standings`.

## Driving it with vmcp

Preconditions:

- Baseline from [README](./README.md) and a classroom Game Session in `round-1:chain-mapping` with `instructorToken`, `participantAToken`, and `participantBToken` saved in `vars.json`.

- **Submit valid 4-cell chain.** Run `vmcp call concept-chains submit-chain submit_concept_chain --json '{"sessionId":"{{sessionId}}","roundNumber":1,"path":[{"row":0,"col":0},{"row":0,"col":1},{"row":0,"col":2},{"row":0,"col":3}],"narrativeExplanation":"Connected physiological pathway across four adjacent cards.","capabilityToken":"{{participantAToken}}"}' --expect-field chain.chainLength=4 --save chainId=chain.chainId`.
- **Refuse non-adjacent path.** Run `vmcp call concept-chains submit-invalid submit_concept_chain --json '{"sessionId":"{{sessionId}}","roundNumber":1,"path":[{"row":0,"col":0},{"row":0,"col":3},{"row":3,"col":0},{"row":3,"col":3}],"narrativeExplanation":"Disconnected path.","capabilityToken":"{{participantAToken}}"}' --expect-code CHAIN_TOPOLOGY_INVALID`.
- **Check Chain-Mapping visibility.** Run `vmcp call concept-chains list-peer-hidden list_round_chains --json '{"sessionId":"{{sessionId}}","roundNumber":1,"capabilityToken":"{{participantBToken}}"}'` (0 chains) and `list-instructor` with `instructorToken` (1 chain).
- **Advance to `round-1:peer-adjudication`, refuse self-vote, peer-approve, and lock with Instructor Final Ruling.**
  - Self-vote with `participantAToken` → `--expect-code CANNOT_VOTE_ON_OWN_CHAIN`.
  - Peer vote with `participantBToken` (`action: "peer-approve"`) → succeeds.
  - Instructor ruling with `instructorToken` (`action: "instructor-approve"`, `feedback`, `qualityScore: 9`) → `chain.verdict.isLocked=true`.
  - Subsequent vote with `participantBToken` → `--expect-code ADJUDICATION_LOCKED_BY_INSTRUCTOR`.
- **Verify round standings.** Run `vmcp call concept-chains standings get_round_standings --json '{"sessionId":"{{sessionId}}","roundNumber":1,"capabilityToken":"{{participantAToken}}"}' --expect-field standings.0.longestValidChainLength=4`.
- **Proof.** `.verification/<run-id>/concept-chains/` holds `PASS` evidence across both learner and instructor roles, and `dev-local.log` contains zero chain narrative text.

## Gotchas

- `qualityScore` in `adjudicate_concept_chain` must be between `1` and `10` (values outside return structured `INVALID_REQUEST_BODY`).
- `keywordIds` is optional; when omitted or supplied on a session with a dealt board, the server resolves Keyword Cards directly from its stored board.
