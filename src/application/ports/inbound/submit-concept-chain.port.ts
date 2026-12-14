import type { GridCoord } from "../../../domain/game-session/concept-chain.js";
import type { VerifiedCapability } from "../outbound/capability-token.port.js";
import type { ClockPort } from "../outbound/clock.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { CurriculumPackRepositoryPort } from "../outbound/persistence/curriculum-pack-repository.port.js";
import type { GameSessionRepositoryPort } from "../outbound/persistence/game-session-repository.port.js";
import type { WriteConflictBackoffPort } from "../outbound/write-conflict-backoff.port.js";

export interface SubmitConceptChainDependencies {
  readonly sessionRepo: GameSessionRepositoryPort;
  /** Supplies the minimum chain length, from the session's pinned Pack Version. */
  readonly packRepo: CurriculumPackRepositoryPort;
  readonly clock: ClockPort;
  /** Waits between write-conflict retries; without one the retrier retries at once. */
  readonly writeConflictBackoff?: WriteConflictBackoffPort;
}

export interface SubmitConceptChainCommand {
  readonly sessionId: string;
  readonly roundNumber: 1 | 2;
  readonly verifiedCapability: VerifiedCapability;
  readonly path: readonly GridCoord[];
  /**
   * Keyword ids claimed by the client. Ignored when the round has a dealt
   * board (the ids come from the board); kept only for legacy sessions.
   */
  readonly keywordIds: readonly string[];
  readonly narrativeExplanation: string;
  readonly stepRationales?: readonly string[];
}

export interface SubmittedChainDto {
  readonly chainId: string;
  readonly participantId: string;
  readonly roundNumber: 1 | 2;
  readonly path: readonly GridCoord[];
  readonly keywordIds: readonly string[];
  readonly narrativeExplanation: string;
  readonly chainLength: number;
  readonly status: string;
  readonly submittedAt: string;
}

export interface SubmitConceptChainResult {
  readonly chain: SubmittedChainDto;
}

export interface SubmitConceptChainUseCasePort {
  execute: (command: SubmitConceptChainCommand, logger?: LoggerPort) => Promise<SubmitConceptChainResult>;
}
