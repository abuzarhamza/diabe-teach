import type { GameSession } from "../../domain/game-session/game-session.js";
import type {
  SubmitConceptChainCommand,
  SubmitConceptChainDependencies,
  SubmitConceptChainResult,
  SubmitConceptChainUseCasePort,
  SubmittedChainDto,
} from "../ports/inbound/submit-concept-chain.port.js";
import type { ClockPort } from "../ports/outbound/clock.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { GameSessionRepositoryPort } from "../ports/outbound/persistence/game-session-repository.port.js";
import {
  ForbiddenRoleError,
  SessionNotFoundError,
} from "../../domain/errors/domain-errors.js";
import { ChainTopology } from "../../domain/game-session/chain-topology.js";
import { ConceptChain } from "../../domain/game-session/concept-chain.js";
import { SessionId } from "../../domain/game-session/session-id.js";
import { CapabilitySessionGuard } from "../services/capability-session-guard.js";
import { GameSessionUpdateRetrier } from "../services/game-session-update-retrier.js";
import { SessionPackLoader } from "../services/session-pack-loader.js";
import { SilentLogger } from "../services/silent-logger.js";

export class SubmitConceptChainUseCase
implements SubmitConceptChainUseCasePort {
  readonly #sessionRepo: GameSessionRepositoryPort;
  readonly #sessionUpdates: GameSessionUpdateRetrier;
  /** Reads the session's pinned Pack Version (or the latest, for legacy sessions). */
  readonly #packs: SessionPackLoader;
  readonly #clock: ClockPort;

  public constructor(deps: SubmitConceptChainDependencies) {
    this.#sessionRepo = deps.sessionRepo;
    this.#sessionUpdates = new GameSessionUpdateRetrier(deps.sessionRepo, deps.writeConflictBackoff);
    this.#packs = new SessionPackLoader(deps.packRepo);
    this.#clock = deps.clock;
  }

  public async execute(
    command: SubmitConceptChainCommand,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<SubmitConceptChainResult> {
    // Read the time on arrival so storage latency does not eat the grace period.
    const receivedAt = this.#clock.now();

    CapabilitySessionGuard.assertMatchesSession(command.verifiedCapability, command.sessionId);
    if (command.verifiedCapability.role !== "participant") {
      throw new ForbiddenRoleError("Only participants can submit chains.");
    }

    const participantId = command.verifiedCapability.participantId;
    if (!participantId) {
      throw new ForbiddenRoleError("Participant ID is required.");
    }

    // The minimum chain length is the one the round's board was dealt with.
    // A round without a board (legacy sessions) reads it from the session's
    // Curriculum Pack. The update below runs synchronously, so the minimum is
    // settled first (its first attempt reuses this session); a dealt board,
    // and a session's pack and version, never change, so a retry needs no
    // reload.
    const sessionId = SessionId.from(command.sessionId);
    const loaded = await this.#sessionRepo.findById(sessionId);
    if (!loaded) {
      throw new SessionNotFoundError(command.sessionId);
    }
    const minChainLength = await this.#minChainLengthFor(loaded, command.roundNumber, logger);

    // Built once, so a retry keeps the same chain id and submission time.
    let built: ConceptChain | undefined;
    const chain = await this.#sessionUpdates.run(
      sessionId,
      (session) => {
        ChainTopology.assertValid(command.path, minChainLength);

        built ??= ConceptChain.create({
          participantId,
          roundNumber: command.roundNumber,
          path: command.path,
          keywordIds: command.keywordIds,
          narrativeExplanation: command.narrativeExplanation,
          stepRationales: command.stepRationales,
        });

        return session.addChain(built, receivedAt);
      },
      { loaded, logger },
    );
    logger.info(
      {
        sessionId: command.sessionId,
        roundNumber: chain.roundNumber,
        chainId: chain.chainId,
        length: chain.chainLength,
      },
      "chain submitted",
    );

    const chainDto: SubmittedChainDto = {
      chainId: chain.chainId,
      participantId: chain.participantId,
      roundNumber: chain.roundNumber,
      path: chain.path,
      keywordIds: chain.keywordIds,
      narrativeExplanation: chain.narrativeExplanation,
      chainLength: chain.chainLength,
      status: chain.status,
      submittedAt: chain.submittedAt.toISOString(),
    };

    return { chain: chainDto };
  }

  /** The dealt board's minimum for `roundNumber`, or the pack's when the round has no board. */
  async #minChainLengthFor(session: GameSession, roundNumber: 1 | 2, logger: LoggerPort): Promise<number> {
    return session.boardForRound(roundNumber)?.minChainLength
      ?? (await this.#packs.load(session, logger)).minChainLength;
  }
}
