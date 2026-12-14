import type {
  LeaveGameSessionCommand,
  LeaveGameSessionDependencies,
  LeaveGameSessionResult,
  LeaveGameSessionUseCasePort,
} from "../ports/inbound/leave-game-session.port.js";
import type { ClockPort } from "../ports/outbound/clock.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import { ForbiddenRoleError } from "../../domain/errors/domain-errors.js";
import { SessionId } from "../../domain/game-session/session-id.js";
import { PublicSessionStateProjector } from "../dtos/public-session-state-projector.js";
import { CapabilitySessionGuard } from "../services/capability-session-guard.js";
import { GameSessionUpdateRetrier } from "../services/game-session-update-retrier.js";
import { SilentLogger } from "../services/silent-logger.js";

/** A learner leaves the Game Session (participant only; leaving again is a no-op). */
export class LeaveGameSessionUseCase implements LeaveGameSessionUseCasePort {
  readonly #sessionUpdates: GameSessionUpdateRetrier;
  readonly #clock: ClockPort;

  public constructor(deps: LeaveGameSessionDependencies) {
    this.#sessionUpdates = new GameSessionUpdateRetrier(deps.sessionRepo, deps.writeConflictBackoff);
    this.#clock = deps.clock;
  }

  public async execute(
    command: LeaveGameSessionCommand,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<LeaveGameSessionResult> {
    CapabilitySessionGuard.assertMatchesSession(command.verifiedCapability, command.sessionId);
    if (command.verifiedCapability.role !== "participant") {
      throw new ForbiddenRoleError("Only participants can leave a session.");
    }
    const participantId = command.verifiedCapability.participantId;
    if (!participantId) {
      throw new ForbiddenRoleError("Participant ID is required.");
    }

    const now = this.#clock.now();
    const session = await this.#sessionUpdates.run(SessionId.from(command.sessionId), (session) => {
      session.leave(participantId, now);
      return session;
    }, { logger });
    logger.info({ sessionId: command.sessionId, participantId }, "learner left");

    return {
      state: PublicSessionStateProjector.toDto(session),
    };
  }
}
