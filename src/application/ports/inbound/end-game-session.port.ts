import type { VerifiedCapability } from "../outbound/capability-token.port.js";
import type { ClockPort } from "../outbound/clock.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { GameSessionRepositoryPort } from "../outbound/persistence/game-session-repository.port.js";
import type { WriteConflictBackoffPort } from "../outbound/write-conflict-backoff.port.js";
import type { PublicSessionStateDto } from "./create-game-session.port.js";

export interface EndGameSessionDependencies {
  readonly sessionRepo: GameSessionRepositoryPort;
  readonly clock: ClockPort;
  /** Waits between write-conflict retries; without one the retrier retries at once. */
  readonly writeConflictBackoff?: WriteConflictBackoffPort;
}

export interface EndGameSessionCommand {
  readonly sessionId: string;
  readonly verifiedCapability: VerifiedCapability;
}

export interface EndGameSessionResult {
  readonly state: PublicSessionStateDto;
}

export interface EndGameSessionUseCasePort {
  execute: (command: EndGameSessionCommand, logger?: LoggerPort) => Promise<EndGameSessionResult>;
}
