import type { PhaseIdentifier } from "../../../domain/game-session/game-session.types.js";
import type { BoardSeedGeneratorPort, SeededRandomPort } from "../outbound/board-randomness.port.js";
import type { VerifiedCapability } from "../outbound/capability-token.port.js";
import type { ClockPort } from "../outbound/clock.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { CurriculumPackRepositoryPort } from "../outbound/persistence/curriculum-pack-repository.port.js";
import type { GameSessionRepositoryPort } from "../outbound/persistence/game-session-repository.port.js";
import type { WriteConflictBackoffPort } from "../outbound/write-conflict-backoff.port.js";
import type { PublicSessionStateDto } from "./create-game-session.port.js";

export interface TransitionSessionPhaseDependencies {
  readonly sessionRepo: GameSessionRepositoryPort;
  readonly packRepo: CurriculumPackRepositoryPort;
  readonly clock: ClockPort;
  readonly seededRandom: SeededRandomPort;
  readonly seedGenerator: BoardSeedGeneratorPort;
  /** Waits between write-conflict retries; without one the retrier retries at once. */
  readonly writeConflictBackoff?: WriteConflictBackoffPort;
}

export interface TransitionSessionPhaseCommand {
  readonly sessionId: string;
  readonly verifiedCapability: VerifiedCapability;
  readonly action: "advance" | "jump";
  readonly targetPhase?: PhaseIdentifier;
  /**
   * Seeds the board of the round being entered (overriding the creation seed
   * for Round 1). Ignored when the transition enters no round.
   */
  readonly seed?: string;
}

export interface TransitionSessionPhaseResult {
  readonly state: PublicSessionStateDto;
}

export interface TransitionSessionPhaseUseCasePort {
  execute: (command: TransitionSessionPhaseCommand, logger?: LoggerPort) => Promise<TransitionSessionPhaseResult>;
}
