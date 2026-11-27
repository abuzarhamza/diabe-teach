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

**Status:** done

**Spec:** `../spec.md`

- [x] Backend test: a dealt board records the pinned pack's `minChainLength` (use a pack whose value is not 4).
- [x] Backend test: a chain shorter than the board's `minChainLength` gets 422 `CHAIN_TOPOLOGY_INVALID`, and one at the minimum is accepted, even after a newer Pack Version with a different minimum is registered.
- [x] Backend test: a stored board without the field reads as 4.
- [x] Projection test: the public state's `activeBoard.minChainLength` is present.
- [x] BDD: the session journey gains one step asserting `activeBoard.minChainLength`. That feature alone passes on `dev:local`.
- [x] Contract and generated-schema tests stay green; `typecheck:web` passes with `activeBoard` typed.

## Comments

**Built (2026-11-27).** `RoundBoard` and `DealRoundBoardRequest` carry a required `minChainLength`; `TransitionSessionPhaseUseCase#dealBoardFor` copies `pack.minChainLength` from the Pinned Pack Version (and logs it on the `board dealt` debug line). Mongo: `roundBoards[].minChainLength` is optional in the schema; `MongoGameSessionRepository.#copyRoundBoard` reads a missing value as `CurriculumPack.DEFAULT_MIN_CHAIN_LENGTH` (4). `PublicSessionStateProjector` emits it on `activeBoard`.

**Submit.** `SubmitConceptChainUseCase` takes the minimum from `session.boardForRound(command.roundNumber)` and loads the pack only when that round has no board (legacy). So a submit against a dealt board reads no pack at all: the `session pack loaded` debug line now belongs to the deal request (key-event-logs test updated). Check order is unchanged (topology before phase/deadline).

**Contract.** `BoardGridView.minChainLength` required (integer, min 2). `submitConceptChain` gained an operation `description` (participant only, shape before phase/deadline, no chain-count limit) and its own inline 403 text instead of the shared `ParticipantWriteForbiddenError` ref; the 422 text names the board's minimum. `BoardConfig.adjacencyRule` says `orthogonal-4` is not enforced; that description reaches `request-schemas.generated.ts`, regenerated with `npm run generate:request-schemas`.

**Web.** `sessions-api.ts` exports `BoardCellView` and `BoardGridView` (reusing `KeywordCard` from `packs-api.ts`); `PublicSessionState.activeBoard: BoardGridView | null`. Later tickets: read `state.activeBoard.minChainLength`, never `GET /packs/{id}` (which serves the latest version). `web/tests/support/session-fixtures.ts` still has no `activeBoard` override or board fixture; the first view ticket needs to add one.

**Tests.** `tests/functions/session-board.test.ts` "the dealt board's minimum chain length" (pack at 3, v2 at 5 registered later, no pack read on submit); `tests/adapters/mongo-game-session-repository.test.ts` legacy board reads as 4; BDD step "the active board should need chains of at least 4 Keyword Cards" in `classroom-session-journey.feature`. No manual web check: nothing rendered changed.
