import type { CapabilityTokenSignerPort } from "../outbound/capability-token.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { GameSessionRepositoryPort } from "../outbound/persistence/game-session-repository.port.js";
import type { WriteConflictBackoffPort } from "../outbound/write-conflict-backoff.port.js";
import type { PublicSessionStateDto } from "./create-game-session.port.js";

export interface JoinGameSessionDependencies {
  readonly sessionRepo: GameSessionRepositoryPort;
  readonly tokenSigner: CapabilityTokenSignerPort;
  /** Waits between write-conflict retries; without one the retrier retries at once. */
  readonly writeConflictBackoff?: WriteConflictBackoffPort;
}

export interface JoinGameSessionCommand {
  readonly roomCode: string;
  readonly displayName?: string;
}

export interface JoinGameSessionResult {
  readonly sessionId: string;
  readonly participantId: string;
  readonly participantToken: string;
  readonly state: PublicSessionStateDto;
}

export interface JoinGameSessionUseCasePort {
  execute: (command: JoinGameSessionCommand, logger?: LoggerPort) => Promise<JoinGameSessionResult>;
}
