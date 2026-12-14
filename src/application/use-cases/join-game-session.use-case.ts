import type {
  JoinGameSessionCommand,
  JoinGameSessionDependencies,
  JoinGameSessionResult,
  JoinGameSessionUseCasePort,
} from "../ports/inbound/join-game-session.port.js";
import type { CapabilityTokenSignerPort } from "../ports/outbound/capability-token.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import type { GameSessionRepositoryPort } from "../ports/outbound/persistence/game-session-repository.port.js";
import { RoomCodeNotFoundError, SoloSessionNotJoinableError } from "../../domain/errors/domain-errors.js";
import { RoomCode } from "../../domain/game-session/room-code.js";
import { PublicSessionStateProjector } from "../dtos/public-session-state-projector.js";
import { GameSessionUpdateRetrier } from "../services/game-session-update-retrier.js";
import { SilentLogger } from "../services/silent-logger.js";

export class JoinGameSessionUseCase implements JoinGameSessionUseCasePort {
  readonly #sessionRepo: GameSessionRepositoryPort;
  readonly #sessionUpdates: GameSessionUpdateRetrier;
  readonly #tokenSigner: CapabilityTokenSignerPort;

  public constructor(deps: JoinGameSessionDependencies) {
    this.#sessionRepo = deps.sessionRepo;
    this.#sessionUpdates = new GameSessionUpdateRetrier(deps.sessionRepo, deps.writeConflictBackoff);
    this.#tokenSigner = deps.tokenSigner;
  }

  public async execute(
    command: JoinGameSessionCommand,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<JoinGameSessionResult> {
    const roomCode = RoomCode.from(command.roomCode);
    const found = await this.#sessionRepo.findByRoomCode(roomCode);

    if (!found) {
      throw new RoomCodeNotFoundError(command.roomCode);
    }
    if (found.mode === "solo") {
      throw new SoloSessionNotJoinableError(roomCode.value);
    }

    const { session, participant } = await this.#sessionUpdates.run(
      found.sessionId,
      session => ({
        session,
        participant: session.addParticipant(command.displayName ?? "Anonymous"),
      }),
      { logger },
    );
    logger.info(
      { sessionId: session.sessionId.value, participantId: participant.participantId },
      "learner joined",
    );

    const participantToken = await this.#tokenSigner.signToken({
      role: "participant",
      sessionId: session.sessionId.value,
      participantId: participant.participantId,
    });

    const state = PublicSessionStateProjector.toDto(session);

    return {
      sessionId: session.sessionId.value,
      participantId: participant.participantId,
      participantToken,
      state,
    };
  }
}
