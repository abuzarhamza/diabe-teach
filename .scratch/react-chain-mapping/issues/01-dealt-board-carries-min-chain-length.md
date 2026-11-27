# 01: The dealt board carries its minimum chain length

**What to build:** The round's board in the session state says how many keywords a chain needs, and the server checks chains against that same number.

On the server:
- A board, when dealt (on entering `round-1:chain-mapping` or `round-2:chain-mapping`), records `minChainLength` from the Pinned Pack Version and is persisted with it.
- Chain submission against a dealt board checks the board's value.
- A board stored before this change reads as 4 (`DEFAULT_MIN_CHAIN_LENGTH`).
- The legacy path, where there is no board, keeps today's pack lookup.

The OpenAPI contract (`docs/api/openapi.yaml`) changes as follows:
- `BoardGridView` gains a required integer `minChainLength` (minimum 2).
- `submitConceptChain` says only a participant's Capability Token may submit (403 `FORBIDDEN_ROLE` otherwise).
- `submitConceptChain` says a chain's shape is checked before the phase and the deadline, so a malformed late chain gets 422.
- `submitConceptChain` says there is no limit on how many distinct chains a learner submits.
- `BoardConfig.adjacencyRule` says `orthogonal-4` is not yet enforced (chains are always Chebyshev-8).
- Regenerate the generated request-schema module if the edits reach it, as react-game-setup 04 found.

In the web, `PublicSessionState.activeBoard` is typed as the contract's `BoardGridView | null`, reusing the packs module's `KeywordCard`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Backend test: a dealt board records the pinned pack's `minChainLength` (use a pack whose value is not 4).
- [ ] Backend test: a chain shorter than the board's `minChainLength` gets 422 `CHAIN_TOPOLOGY_INVALID`, and one at the minimum is accepted, even after a newer Pack Version with a different minimum is registered.
- [ ] Backend test: a stored board without the field reads as 4.
- [ ] Projection test: the public state's `activeBoard.minChainLength` is present.
- [ ] BDD: the session journey gains one step asserting `activeBoard.minChainLength`. That feature alone passes on `dev:local`.
- [ ] Contract and generated-schema tests stay green; `typecheck:web` passes with `activeBoard` typed.
